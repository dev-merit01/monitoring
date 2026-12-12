'use client'
import {Workspace} from '../Workspace'
import {remote} from '../transport'
export default function Home(){return <Workspace transport={remote}/>}
