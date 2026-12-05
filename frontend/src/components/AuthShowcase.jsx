import { Calendar, EyeOff, FolderOpen, Hash, Lock, Sparkles } from 'lucide-react';

const HIGHLIGHTS = [
  {
    Icon: Hash,
    title: 'Salons en temps réel',
    desc: 'Discussions par matière et par projet, réponses citées et mentions @nom.',
  },
  {
    Icon: EyeOff,
    title: 'Expression libre & anonyme',
    desc: 'Posez vos questions ou idées anonymement, sous la modération de l’admin.',
  },
  {
    Icon: FolderOpen,
    title: 'Partage de cours sécurisé',
    desc: 'PDF, Word, PowerPoint et images jusqu’à 20 Mo, centralisés par salon.',
  },
  {
    Icon: Calendar,
    title: 'Agenda & rappels intégrés',
    desc: 'Rendus, soutenances et examens synchronisés avec rappels la veille.',
  },
];

export default function AuthShowcase() {
  return (
    <div className="relative hidden overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 p-8 text-white shadow-2xl shadow-indigo-900/25 lg:flex lg:flex-col lg:justify-between xl:p-10">
      <div className="hero-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-fuchsia-400/25 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-20 h-72 w-72 rounded-full bg-sky-400/20 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold backdrop-blur-md">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          Promotion Master Intelligence Artificielle
        </div>

        <div className="space-y-3">
          <h2 className="text-3xl font-extrabold leading-tight tracking-tight xl:text-4xl">
            Toute votre classe réunie au même endroit.
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-indigo-100/90">
            Fini les consignes perdues entre mails et messageries : SAMSI centralise vos échanges, vos documents et vos
            échéances dans un espace privé et rapide.
          </p>
        </div>

        <div className="grid gap-3 pt-2">
          {HIGHLIGHTS.map(({ Icon, title, desc }) => (
            <div
              key={title}
              className="flex items-start gap-3.5 rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md transition hover:bg-white/15"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Icon className="h-4.5 w-4.5 text-white" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold">{title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-indigo-100/85">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="relative mt-8 flex items-center gap-2 border-t border-white/15 pt-4 text-xs text-indigo-100/80">
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Accès réservé par code d’invitation · Minimisation des données (RGPD)</span>
      </div>
    </div>
  );
}
