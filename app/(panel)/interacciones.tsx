"use client";
import { useEffect } from "react";

/** Tooltip de los gráficos (elementos con data-tip) y cierre del selector de fechas al hacer clic afuera */
export function Interacciones() {
  useEffect(() => {
    const box = document.createElement("div");
    box.className = "tip";
    document.body.appendChild(box);
    let activo: Element | null = null;
    const mover = (e: MouseEvent) => {
      const el = (e.target as Element)?.closest?.("[data-tip]");
      if (el !== activo) {
        activo?.classList.remove("on");
        activo = el;
        if (el) { el.classList.add("on"); box.innerHTML = el.getAttribute("data-tip") || ""; box.style.opacity = "1"; }
        else box.style.opacity = "0";
      }
      if (el) {
        const w = box.offsetWidth, h = box.offsetHeight;
        let x = e.clientX + 14, y = e.clientY - h - 12;
        if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
        if (y < 8) y = e.clientY + 18;
        box.style.transform = `translate(${x}px, ${y}px)`;
      }
    };
    const salir = () => { activo?.classList.remove("on"); activo = null; box.style.opacity = "0"; };
    const clic = (e: MouseEvent) => {
      document.querySelectorAll("details.selector[open]").forEach((d) => { if (!d.contains(e.target as Node)) d.removeAttribute("open"); });
    };
    document.addEventListener("mousemove", mover);
    document.addEventListener("mouseleave", salir);
    document.addEventListener("click", clic);
    return () => { document.removeEventListener("mousemove", mover); document.removeEventListener("mouseleave", salir); document.removeEventListener("click", clic); box.remove(); };
  }, []);
  return null;
}
