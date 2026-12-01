import assert from 'node:assert/strict'
import { legacyRedirect, migratedLegacyHref } from '../src/legacy-links'

const origin = 'https://ksm-eko.ru'
assert.equal(legacyRedirect(new URL('/index.php/ceny', origin)), '/services/')
assert.equal(legacyRedirect(new URL('/index.php/ceny/?utm_source=test&preview=1&service=bad', origin)), '/services/?utm_source=test')
assert.equal(legacyRedirect(new URL('/index.php/расписание-врачей', origin)), '/pages/?page=schedule')
assert.equal(legacyRedirect(new URL('/index.php/ceny', origin), '/medic_corp/'), '/medic_corp/services/')
for (const path of ['/unknown/', '/constructor', '/index.php?option=com_content&id=42', '/index.php/%ZZ']) {
  assert.equal(legacyRedirect(new URL(path, origin)), undefined, path)
}
assert.equal(migratedLegacyHref(origin + '/index.php/home/vakansii', '/'), '/pages/?page=vacancies')
assert.equal(migratedLegacyHref(origin + '/index.php/home/vakansii', '/medic_corp/'), origin + '/index.php/home/vakansii')
assert.equal(migratedLegacyHref('https://ksm-eko.ru.evil.example/index.php/ceny', '/'), 'https://ksm-eko.ru.evil.example/index.php/ceny')
console.log('Legacy mappings: Unicode, attribution, unknown paths, base path and external origins passed.')
