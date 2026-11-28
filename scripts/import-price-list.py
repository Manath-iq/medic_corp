"""Import the clinic's current worksheet, preserving existing service URLs.

Usage: python3 scripts/import-price-list.py /path/to/price.xlsx
Only Лист1 is current; архив, Лист2 and Лист3 are not merged into it.
"""
import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}


def clean(value):
    return re.sub(r'\s+', ' ', value or '').strip()


def worksheet(filename):
    with zipfile.ZipFile(filename) as book:
        strings = [''.join(node.itertext()) for node in ET.fromstring(book.read('xl/sharedStrings.xml')).findall('m:si', NS)]
        sheets = ET.fromstring(book.read('xl/workbook.xml')).findall('m:sheets/m:sheet', NS)
        sheet = next(item for item in sheets if item.get('name') == 'Лист1')
        rel_id = sheet.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')
        relationships = ET.fromstring(book.read('xl/_rels/workbook.xml.rels'))
        target = next(item.get('Target') for item in relationships if item.get('Id') == rel_id)
        xml = ET.fromstring(book.read(target.lstrip('/') if target.startswith('/') else 'xl/' + target))
        for row in xml.findall('m:sheetData/m:row', NS):
            cells = {}
            for cell in row.findall('m:c', NS):
                value = cell.find('m:v', NS)
                text = value.text if value is not None else ''.join(cell.find('m:is', NS).itertext()) if cell.find('m:is', NS) is not None else ''
                if cell.get('t') == 's':
                    text = strings[int(text)]
                cells[re.sub(r'\d', '', cell.get('r'))] = clean(text)
            yield int(row.get('r')), cells


CATEGORIES = {
    'endocrinology': 'Эндокринология',
    'surgery': 'Гинекологические операции и исследования',
    'procedures': 'Амбулаторные процедуры',
    'clinical-tests': 'Клинические анализы',
    'cytology': 'Цитология',
    'hemostasis': 'Гемостаз',
    'biochemistry': 'Биохимия крови',
    'hormones': 'Гормоны крови',
    'tumor-markers': 'Онкомаркеры',
    'checkups': 'Комплексные обследования',
    'immunology': 'Иммунологические исследования',
    'vitamins': 'Витамины и жирные кислоты',
    'infections': 'Маркеры инфекционных заболеваний',
    'pcr': 'ПЦР-диагностика',
    'microbiology': 'Микробиологические исследования',
    'immunohealth': 'Тесты «Иммунохелс»',
    'ivf': 'Программа ЭКО',
    'donor-programs': 'Донорские программы',
    'insemination': 'Внутриматочная инсеминация',
    'cryopreservation': 'Криоконсервация и хранение',
    'pgt': 'Генетическое тестирование эмбрионов',
    'day-hospital': 'Дневной стационар',
}
PREFIX_CATEGORY = dict(zip(
    ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '19', '22', '24', '25', '26', '27', '29', '30'],
    ['diagnostics', 'surgery', 'procedures', 'clinical-tests', 'cytology', 'hemostasis', 'biochemistry', 'hormones', 'tumor-markers', 'checkups', 'immunology', 'vitamins', 'infections', 'genetics', 'pcr', 'microbiology', 'immunohealth', 'ivf', 'donor-programs', 'insemination', 'cryopreservation', 'andrology', 'pgt', 'day-hospital'],
))
CONSULTATIONS = {
    '1.1': 'reproduction', '1.2': 'reproduction', '1.3': 'gynecology',
    '1.4': 'gynecology', '1.4.1': 'gynecology', '1.5': 'embryology',
    '1.6': 'endocrinology', '1.6.1': 'endocrinology', '1.9': 'andrology',
    '1.10': 'andrology', '1.11': 'therapy', '1.12': 'therapy', '1.13': 'therapy',
    '3.2': 'andrology',
}


def main():
    catalog_path = ROOT / 'src/services.json'
    catalog = json.loads(catalog_path.read_text())
    existing = {service['sourceCode'].split()[0]: service for service in catalog['services'] if service['sourceCode']}
    records = {}
    current = None
    for row, cells in worksheet(sys.argv[1]):
        code_match = re.match(r'^(\d+(?:\.\d+)+)(?:\s|$)', cells.get('A', ''))
        if code_match and cells.get('C'):
            code = code_match[1]
            raw_price = cells.get('D', '').replace(' ', '').replace(',', '.')
            amount = float(raw_price) if raw_price else None
            if amount is not None and amount.is_integer():
                amount = int(amount)
            record = dict(code=code, title=cells['C'], amount=amount, row=row,
                          sourceCode=cells['A'], nomenclature=cells.get('B', ''), includes=[])
            if code in records:
                assert records[code]['title'] == record['title'] and records[code]['amount'] == amount, f'Conflicting duplicate {code}'
            else:
                records[code] = record
            current = records[code]
        elif cells.get('A'):
            current = None
        elif cells.get('C') and current and row not in (635, 640):
            current['includes'].append(cells['C'])

    services = []
    for code, record in records.items():
        old = existing.get(code, {})
        category = CONSULTATIONS.get(code) or PREFIX_CATEGORY[code.split('.')[0]]
        note = 'Окончательную стоимость уточняйте при записи.'
        if record['amount'] is None:
            note = 'В предоставленном прайсе цена не указана. Уточните стоимость в регистратуре.'
        if code.startswith('24.2.'):
            note += ' Расконсервация ооцитов, оплодотворение, культивирование и перенос эмбрионов оплачиваются отдельно.'
        if code in ('29.2', '29.2.2', '29.4', '29.5', '29.6', '29.7', '29.8', '29.10'):
            note += ' Исследование каждого последующего эмбриона оплачивается отдельно.'
        includes = record['includes'] or [record['title']]
        services.append({
            'id': old.get('id', 'price-' + code.replace('.', '-')),
            'categoryId': category, 'title': record['title'],
            'summary': old.get('summary', f'Код услуги: {code}'),
            'price': {'amount': record['amount'], 'currency': 'RUB', 'kind': 'fixed' if record['amount'] is not None else 'onRequest', 'note': note},
            'sourceCode': record['sourceCode'],
            'description': record['title'], 'includes': includes,
            'preparation': old.get('preparation', 'Порядок записи и подготовку к процедуре или исследованию уточните в регистратуре. Необходимость услуги обсуждается с врачом.'),
            'doctorIds': old.get('doctorIds', []),
            'sourceUrl': '', 'verifiedAt': '2026-11-28', 'contentStatus': 'verified',
            'showOnHome': old.get('showOnHome', code in ('1.1', '1.2', '1.5', '1.9', '1.11')),
            'nomenclatureCode': record['nomenclature'], 'sourceSheet': 'Лист1', 'sourceRow': record['row'],
        })
    services.extend(service for service in catalog['services'] if not service['sourceCode'])
    assert len({service['id'] for service in services}) == len(services)
    categories = catalog['categories']
    for key, title in CATEGORIES.items():
        if not any(category['id'] == key for category in categories):
            categories.append({'id': key, 'title': title, 'description': ''})
    catalog['services'] = services
    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    print(f'Imported {len(records)} unique price entries; {len(services)} service cards.')
    print('No price:', ', '.join(code for code, record in records.items() if record['amount'] is None))


if __name__ == '__main__':
    main()
