import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { characters } from './avatar/characters'
import './styles.css'

const selection = new URLSearchParams(window.location.search).get('character')
const character = selection === 'whale' ? characters.whale : characters.luma
if (selection === 'whale') document.title = `${character.name} · Luma Studio`

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App character={character} />
  </React.StrictMode>,
)
