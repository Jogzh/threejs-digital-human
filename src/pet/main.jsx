import React from 'react'
import { createRoot } from 'react-dom/client'
import PetPage from './PetPage'
import './pet.css'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <PetPage />
  </React.StrictMode>,
)
