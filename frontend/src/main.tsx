import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import Home from './pages/Home'
import History from './pages/History'
// import './styles.css'

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <div style={{maxWidth:900, margin:'20px auto', padding:12}}>
        <nav style={{display:'flex', gap:12, marginBottom:12}}>
          <Link to="/">Home</Link>
          <Link to="/history">History</Link>
        </nav>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/history" element={<History />} />
        </Routes>
      </div>
    </BrowserRouter>
  </React.StrictMode>
)
