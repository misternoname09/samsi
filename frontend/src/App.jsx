import { useEffect, useState } from 'react';
import Header from './components/Header.jsx';
import { api } from './lib/api.js';
import { socket } from './lib/socket.js';

function StatusRow({ label, state, detail }) {
  const styles = {
    ok: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    ko: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
    wait: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  };
  const text = { ok: 'Opérationnel', ko: 'Indisponible', wait: 'Vérification…' };
  return (
    <li className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-medium">{label}</p>
        {detail && <p className="text-sm text-slate-500 dark:text-slate-400">{detail}</p>}
      </div>
      <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${styles[state]}`}>{text[state]}</span>
    </li>
  );
}

export default function App() {
  const [apiState, setApiState] = useState({ state: 'wait' });
  const [rtState, setRtState] = useState({ state: 'wait' });

  useEffect(() => {
    api('/health')
      .then((d) => setApiState({ state: 'ok', detail: `Réponse du serveur à ${new Date(d.time).toLocaleTimeString('fr-FR')}` }))
      .catch((e) => setApiState({ state: 'ko', detail: e.message }));

    const onWelcome = (d) => setRtState({ state: 'ok', detail: d.message });
    const onError = () => setRtState({ state: 'ko', detail: 'Connexion Socket.IO impossible' });
    socket.on('bienvenue', onWelcome);
    socket.on('connect_error', onError);
    socket.connect();
    return () => {
      socket.off('bienvenue', onWelcome);
      socket.off('connect_error', onError);
      socket.disconnect();
    };
  }, []);

  return (
    <div className="min-h-dvh">
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-2xl font-bold sm:text-3xl">Bienvenue sur SAMSI</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          La plateforme de communication de la classe : salons, messages privés, fichiers, annonces et agenda.
        </p>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">État du système</h2>
          <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
            <StatusRow label="API (Express)" {...apiState} />
            <StatusRow label="Temps réel (Socket.IO)" {...rtState} />
          </ul>
        </section>
      </main>
    </div>
  );
}
