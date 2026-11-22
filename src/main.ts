import { createApp } from 'vue'
import {
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'
import './style.css'
import App from './App.vue'

Chart.register(BarElement, CategoryScale, LinearScale, LineElement, PointElement, Filler, Legend, Tooltip)

createApp(App).mount('#app')
