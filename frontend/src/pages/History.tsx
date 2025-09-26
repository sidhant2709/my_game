import React from 'react'
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale } from 'chart.js'
import { Bar } from 'react-chartjs-2'

ChartJS.register(BarElement, CategoryScale, LinearScale)

export default function History() {
  const [rows, setRows] = React.useState<any[]>([])
  React.useEffect(() => {
    fetch('/api/history').then(r=>r.json()).then(setRows).catch(console.error)
  }, [])
  const labels = rows.map(r => new Date(r.createdAt).toLocaleString())
  const data = {
    labels,
    datasets: [{ label: 'Risk score', data: rows.map(r=>r.score) }]
  }
  return (
    <div>
      <h2>History</h2>
      <div style={{width: '100%', maxWidth: 800}}>
        <Bar data={data} />
      </div>
      <ul>
        {rows.map(r=>(
          <li key={r.id}>
            [{new Date(r.createdAt).toLocaleString()}] Score: {r.score} Level: {r.level} — {r.llmText}
          </li>
        ))}
      </ul>
    </div>
  )
}
