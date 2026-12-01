import { useRef, useState } from 'react'
import { Eye, SlidersHorizontal } from '@phosphor-icons/react'
import { defaultAccessibility, updateAccessibility, useAccessibility } from './accessibility'
import './accessibility.css'
import { cmsEnabled, siteContent } from './content'

export default function AccessibilityTools() {
  const settings = useAccessibility()
  const [expanded, setExpanded] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const panelOpen = settings.enabled && expanded

  function closeSettings() {
    setExpanded(false)
    toggle.current?.focus()
  }

  return <div className="accessibility-tools">
    <div className="reading-bar">
      <div className="reading-bar-inner">
        {(cmsEnabled || siteContent()) && <a className="reading-search" href={`${import.meta.env.BASE_URL}pages/?page=search`} aria-label="Поиск по сайту">Поиск</a>}
        {settings.enabled && <span className="reading-label"><Eye aria-hidden="true" />Версия для слабовидящих</span>}
        <button ref={toggle} type="button" className="reading-toggle" aria-expanded={panelOpen} aria-controls="reading-settings" onClick={() => {
          if (!settings.enabled) {
            updateAccessibility({ enabled: true })
            setExpanded(true)
            window.scrollTo({ top: 0, behavior: 'instant' })
          } else setExpanded(!expanded)
        }}>
          {settings.enabled ? <SlidersHorizontal aria-hidden="true" /> : <Eye aria-hidden="true" />}
          {settings.enabled ? 'Настройки вида' : 'Версия для слабовидящих'}
        </button>
        {settings.enabled && <button type="button" onClick={() => {
          updateAccessibility({ enabled: false })
          closeSettings()
        }}>Обычная версия</button>}
      </div>
    </div>
    <section id="reading-settings" className="reading-settings" aria-label="Настройки версии для слабовидящих" hidden={!panelOpen} onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); closeSettings() }
    }}>
      <div className="reading-fields">
        <fieldset><legend>Размер текста</legend><div className="reading-options">
          {(['normal', 'large', 'extra'] as const).map((size, index) => <button type="button" key={size} aria-pressed={settings.size === size} onClick={() => updateAccessibility({ size })}>{['Обычный', 'Крупный', 'Очень крупный'][index]}</button>)}
        </div></fieldset>
        <fieldset><legend>Цвет сайта</legend><div className="reading-options">
          {(['light', 'dark', 'blue'] as const).map((theme, index) => <button type="button" key={theme} aria-pressed={settings.theme === theme} onClick={() => updateAccessibility({ theme })}>{['Чёрный на белом', 'Белый на чёрном', 'Тёмный на голубом'][index]}</button>)}
        </div></fieldset>
        <fieldset><legend>Интервалы</legend><div className="reading-options">
          {(['normal', 'wide'] as const).map((spacing, index) => <button type="button" key={spacing} aria-pressed={settings.spacing === spacing} onClick={() => updateAccessibility({ spacing })}>{['Обычные', 'Увеличенные'][index]}</button>)}
        </div></fieldset>
        <fieldset><legend>Фотографии</legend><div className="reading-options">
          {(['show', 'gray', 'hide'] as const).map((images, index) => <button type="button" key={images} aria-pressed={settings.images === images} onClick={() => updateAccessibility({ images })}>{['Цветные', 'Чёрно-белые', 'Скрыть'][index]}</button>)}
        </div></fieldset>
      </div>
      <p className="reading-hint">Анимация отключена. Документы доступны при любом режиме фотографий. Настройки сохраняются в этом браузере, если разрешено локальное хранение.</p>
      <div className="reading-options reading-footer">
        <button type="button" onClick={() => updateAccessibility({ ...defaultAccessibility, enabled: true })}>Сбросить настройки</button>
        <button type="button" onClick={closeSettings}>Свернуть настройки</button>
      </div>
    </section>
  </div>
}
