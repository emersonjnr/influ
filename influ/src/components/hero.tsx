// Fundo colorido de tela cheia, usado na home e no login.
// É feito só com CSS (gradientes em camadas que "flutuam") — por isso fica nítido
// em qualquer tela e não pesa nada para baixar.
//
// 💡 Quer usar uma FOTO no lugar? Coloque o arquivo em /public (ex.: public/hero.jpg)
//    e troque a linha abaixo para:  const HERO_PHOTO = "/hero.jpg";
//    As cores continuam por cima da foto, deixando tudo com a cara do Influ.
import { Medal } from "./ui";

const HERO_PHOTO: string | null = null;

export function HeroBackdrop({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return (
    <div className={`hero ${className}`}>
      {HERO_PHOTO && <div className="hero-photo" style={{ backgroundImage: `url(${HERO_PHOTO})` }} aria-hidden />}
      <div className="hero-blob hero-blob-1" aria-hidden />
      <div className="hero-blob hero-blob-2" aria-hidden />
      <div className="hero-blob hero-blob-3" aria-hidden />
      <div className="hero-blob hero-blob-4" aria-hidden />
      <div className="hero-grain" aria-hidden />
      {children}
    </div>
  );
}

/** Cartões flutuantes: mostram o produto em ação (perfil, serviço, parceria fechada) */
export function HeroCards() {
  return (
    <div className="relative mx-auto h-[400px] w-full max-w-[460px] sm:h-[460px]" aria-hidden>
      {/* perfil de influenciadora */}
      <div className="float-card float-a absolute left-0 top-2 w-[230px] sm:w-[250px]">
        <div className="flex items-center gap-3">
          <img src="/demo/avatar-millena.jpg" alt="" className="size-12 rounded-full object-cover ring-2 ring-white" />
          <div className="min-w-0">
            <p className="truncate font-bold text-ink">Millena Costa</p>
            <p className="text-xs text-mute">Gastronomia · 48 mil</p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <Medal tier="PRATA" />
          <span className="text-sm font-bold text-pink">♥ 12,4 mil</span>
        </div>
      </div>

      {/* serviço do "cardápio" */}
      <div className="float-card float-b absolute right-0 top-[120px] w-[200px] overflow-hidden !p-0 sm:top-[110px] sm:w-[215px]">
        <img src="/demo/prod-lanche.jpg" alt="" className="h-[96px] w-full object-cover" />
        <div className="p-3">
          <p className="text-sm font-bold text-ink">Reels de 30 s</p>
          <p className="text-xs text-mute">entrega em 3 dias</p>
          <p className="mt-1 font-extrabold text-hot">R$ 180</p>
        </div>
      </div>

      {/* parceria fechada */}
      <div className="float-card float-c absolute bottom-6 left-4 w-[250px] sm:left-6">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-full bg-jade text-white">✓</span>
          <p className="font-bold text-ink">Parceria fechada!</p>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <img src="/demo/avatar-roberto.jpg" alt="" className="size-7 rounded-full object-cover" />
          <span className="text-xs text-mute">+</span>
          <span className="grid size-7 place-items-center rounded-full bg-hot text-[.7rem] font-bold text-white">PZ</span>
          <span className="ml-auto text-sm font-extrabold text-jade">R$ 450</span>
        </div>
        <p className="mt-2 rounded-lg bg-jade-soft px-2 py-1 text-[.72rem] font-semibold text-jade">🔒 Pagamento protegido até a entrega</p>
      </div>

      {/* corações subindo */}
      <span className="heart-pop absolute right-12 top-2 text-3xl">❤️</span>
      <span className="heart-pop heart-pop-2 absolute right-4 bottom-24 text-2xl">💛</span>
      <span className="heart-pop heart-pop-3 absolute left-[48%] top-[42%] text-xl">💜</span>
    </div>
  );
}
