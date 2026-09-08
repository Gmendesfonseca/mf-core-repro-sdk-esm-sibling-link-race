// Standalone entry. Only exists so `vite build` has an HTML entry; the bug is
// in what the remote container emits, not in this file.
import { createRoot } from 'react-dom/client'
import Thing from './thing.jsx'

createRoot(document.getElementById('root')).render(<Thing />)
