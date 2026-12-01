#!/usr/bin/env python3
"""Online SQLite backup plus the immutable files referenced by that exact snapshot."""
import json
import shutil
import sqlite3
import sys
from pathlib import Path


def copy_file(source, destination, expected_size):
    if source.is_symlink() or not source.is_file():
        raise RuntimeError(f"Missing or unsafe backup source: {source.name}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)
    if expected_size is not None and destination.stat().st_size != expected_size:
        raise RuntimeError(f"File size mismatch: {source.name}")


def filename(value):
    if not isinstance(value, str) or not value or Path(value).name != value or '\\' in value or value.startswith('.'):
        raise RuntimeError('Unsafe filename in database snapshot')
    return value


def snapshot_storage(source, destination):
    source = Path(source).resolve()
    destination = Path(destination).resolve()
    # Never overwrite a previous backup or place it inside the live storage.
    if destination.exists() or destination.is_relative_to(source):
        raise RuntimeError('Backup destination must be new and outside live storage')
    (destination / 'data').mkdir(parents=True, mode=0o700)
    database = destination / 'data/clinic.db'
    with sqlite3.connect((source / 'data/clinic.db').as_uri() + '?mode=ro', uri=True) as live:
        with sqlite3.connect(database) as backup:
            live.backup(backup, pages=256, sleep=0.05)
    with sqlite3.connect(database) as backup:
        if backup.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
            raise RuntimeError('SQLite integrity check failed')
        documents = backup.execute('SELECT filename, filesize FROM documents WHERE filename IS NOT NULL').fetchall()
        documents += backup.execute('SELECT version_filename, version_filesize FROM _documents_v WHERE version_filename IS NOT NULL').fetchall()
        files = {}
        for name, size in documents:
            name = filename(name)
            if name in files and files[name] != size:
                raise RuntimeError(f'Conflicting immutable document versions: {name}')
            files[name] = size
        for name, size in files.items():
            # The CMS keeps immutable history before committing document metadata.
            # Payload can remove the old upload during a replacement; history survives.
            archived = source / 'data/document-history' / name
            original = archived if archived.is_file() else source / 'uploads/documents' / name
            history = destination / 'data/document-history' / name
            copy_file(original, history, size)
            copy_file(history, destination / 'uploads/documents' / name, size)

        columns = [row[1] for row in backup.execute('PRAGMA table_info(media)')]
        media_columns = [name for name in columns if name == 'filename' or name.endswith('_filename')]
        if 'filename' not in media_columns:
            raise RuntimeError('Unsupported media schema')
        media_files = 0
        for column in media_columns:
            size_column = column.removesuffix('filename') + 'filesize'
            if size_column not in columns:
                raise RuntimeError(f'Missing file size column: {column}')
            for name, size in backup.execute(f'SELECT "{column}", "{size_column}" FROM media WHERE "{column}" IS NOT NULL'):
                name = filename(name)
                copy_file(source / 'uploads/media' / name, destination / 'uploads/media' / name, size)
                media_files += 1
    # Empty collections still need their upload directories after restore.
    for folder in ['uploads/media', 'uploads/documents', 'data/document-history']:
        (destination / folder).mkdir(parents=True, exist_ok=True)
    return {'integrity': 'ok', 'documentsIncludingVersions': len(files), 'mediaFiles': media_files}


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Usage: snapshot-storage.py SOURCE_STORAGE NEW_DESTINATION')
    print(json.dumps(snapshot_storage(sys.argv[1], sys.argv[2])))
