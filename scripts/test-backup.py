import importlib.util
import sqlite3
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('snapshot_storage', Path(__file__).resolve().parents[1] / 'deploy/snapshot-storage.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class BackupTest(unittest.TestCase):
    def test_snapshot_and_retained_documents(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / 'live'
            (source / 'data/document-history').mkdir(parents=True)
            (source / 'uploads/media').mkdir(parents=True)
            with sqlite3.connect(source / 'data/clinic.db') as database:
                database.executescript('''
                    PRAGMA journal_mode=WAL;
                    CREATE TABLE documents (filename TEXT, filesize INTEGER);
                    CREATE TABLE _documents_v (version_filename TEXT, version_filesize INTEGER);
                    CREATE TABLE media (filename TEXT, filesize INTEGER, sizes_card_filename TEXT, sizes_card_filesize INTEGER);
                    INSERT INTO documents VALUES ('new.pdf', 3);
                    INSERT INTO _documents_v VALUES ('old.pdf', 3);
                    INSERT INTO media VALUES ('photo.webp', 5, 'photo-card.webp', 4);
                ''')
            for name, body in [('new.pdf', b'new'), ('old.pdf', b'old')]:
                (source / 'data/document-history' / name).write_bytes(body)
            (source / 'uploads/media/photo.webp').write_bytes(b'photo')
            (source / 'uploads/media/photo-card.webp').write_bytes(b'card')
            result = module.snapshot_storage(source, root / 'backup')
            self.assertEqual(result, {'integrity': 'ok', 'documentsIncludingVersions': 2, 'mediaFiles': 2})
            self.assertEqual((root / 'backup/uploads/documents/old.pdf').read_bytes(), b'old')
            with sqlite3.connect(root / 'backup/data/clinic.db') as restored:
                self.assertEqual(restored.execute('PRAGMA integrity_check').fetchone(), ('ok',))
                self.assertEqual(restored.execute('SELECT filename FROM documents').fetchone(), ('new.pdf',))
            with self.assertRaises(RuntimeError):
                module.snapshot_storage(source, root / 'backup')
            with self.assertRaises(RuntimeError):
                module.snapshot_storage(source, source / 'nested')
            (source / 'uploads/media/photo.webp').write_bytes(b'changed')
            with self.assertRaisesRegex(RuntimeError, 'size mismatch'):
                module.snapshot_storage(source, root / 'broken')


if __name__ == '__main__':
    unittest.main()
