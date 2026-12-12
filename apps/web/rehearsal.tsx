import {createRoot} from 'react-dom/client'
import {Workspace} from './Workspace'
import {portable} from './transport'
import '../../packages/ui/styles.css'
import './workspace.css'
createRoot(document.getElementById('app')!).render(<Workspace transport={portable()}/>)
