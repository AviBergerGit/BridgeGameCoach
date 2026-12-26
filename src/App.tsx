import React, { useEffect } from 'react';
import './style.css';
import './bt/bt.css';

// Bridge Game Coach: the game is plain JS under src/bt (ported from the WPF app).
export function App() {
    useEffect(() => { import('./bt/main.js' as any); }, []);
    return <div className="bt-wrap"><div id="app" /><div id="modal" hidden /></div>;
}
