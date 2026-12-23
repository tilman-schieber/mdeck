import './preactCompat.js'
import { h, render } from 'preact'
import '../home/home.css'
import { Home } from '../home/Home.jsx'

render(<Home />, document.getElementById('home-root'))
