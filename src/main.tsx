import React from 'react';
import { createRoot } from 'react-dom/client';
import { SolarisMockSandbox } from './components/ui/SolarisMockSandbox';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <main className="min-h-screen bg-[#050506] p-4 md:p-6">
    <SolarisMockSandbox />
  </main>
);