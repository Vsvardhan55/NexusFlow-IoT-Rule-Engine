
import { io } from 'socket.io-client'

const socket = io(
  import.meta.env.VITE_API_URL || 'http://localhost:5000',
  {
    autoConnect: true,
  }
)
socket.on('telemetry:batch', (payload) => {
  console.log('Live telemetry received:', payload)
})
socket.on('workflow:alert', (payload) => {
  console.log('LIVE WORKFLOW ALERT RECEIVED:', payload)
})

export default socket
