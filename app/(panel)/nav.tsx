"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { Rol } from "../../lib/permisos";

const I: Record<string, ReactNode> = {
  resumen: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  proyectos: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M9 4.5v15M15 4.5v15" /></>,
  ideas: <><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 00-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0012 3z" /></>,
  resultados: <><path d="M4 20V11M10 20V5M16 20v-6M21 20H3" /></>,
  config: <><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" /></>,
};

export function Nav({ estado, rol, insignias, quien }: {
  estado: { t: string; c: string; title?: string }; rol: Rol; insignias: { proyectos: number; ideas: number }; quien?: string | null;
}) {
  const path = usePathname();
  const [embebido, setEmbebido] = useState(false);
  useEffect(() => { try { setEmbebido(window.self !== window.top); } catch { setEmbebido(true); } }, []);
  useEffect(() => { document.body.classList.toggle("embebido", embebido); }, [embebido]);
  const activa = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  const tabs = [
    { href: "/", label: "Resumen", i: "resumen" },
    { href: "/proyectos", label: "Proyectos", i: "proyectos", badge: insignias.proyectos, badgeT: "para mirar: vencidos o sin movimiento" },
    { href: "/ideas", label: "Ideas", i: "ideas", badge: insignias.ideas, badgeT: "ideas esperando respuesta" },
    { href: "/resultados", label: "Resultados", i: "resultados" },
    ...(rol === "admin" ? [{ href: "/configuracion", label: "Configuración", i: "config" }] : []),
  ];
  return (
    <aside className="lateral">
      <div className="marca">
        <span className="punto">
          <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 4v16M12 4v10M19 4v6" /></svg>
        </span>
        <span className="txt">Proyectos</span>
      </div>
      <nav className="menu">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className={activa(t.href) ? "activa" : ""} title={t.label}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{I[t.i]}</svg>
            <span className="txt">{t.label}</span>
            {"badge" in t && t.badge ? <span className={`insignia ${t.href === "/ideas" ? "neutra" : "ambar"}`} title={`${t.badge} ${t.badgeT}`}>{t.badge}</span> : null}
          </Link>
        ))}
      </nav>
      <div className="pie">
        <Link href="/proyectos?f=curso" className={`estado ${estado.c}`} title={estado.title ?? estado.t}><i /><span className="txt">{estado.t}</span></Link>
        {quien && <span className="estado yo" title={`Entraste como ${quien}${rol === "viewer" ? " (solo lectura)" : ""}`}><i /><span className="txt">{quien}{rol === "viewer" ? " · lectura" : ""}</span></span>}
        <form action="/api/logout" method="post"><button className="salir" title="Salir">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" /></svg>
          <span className="txt">Salir</span>
        </button></form>
      </div>
    </aside>
  );
}
