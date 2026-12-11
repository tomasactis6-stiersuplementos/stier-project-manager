import { listarPersonas } from "../../lib/personas";
import { MarcaIcono } from "../(panel)/ui";

export const dynamic = "force-dynamic";

export default async function Quien({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const personas = await listarPersonas(true);
  return (
    <main className="login">
      <div className="tarjeta">
        <div className="marca"><span className="punto"><MarcaIcono /></span>Proyectos</div>
        <h1>¿Quién sos?</h1>
        <p>Lo usamos para firmar tus ideas y comentarios. Te lo preguntamos una sola vez.</p>
        {sp.error && <div className="aviso rojo" style={{ marginBottom: 14 }}>Elegí una persona de la lista.</div>}
        {personas.length === 0 ? (
          <div className="aviso ambar">Todavía no hay personas cargadas. Pedile a Tomás que las agregue en Configuración.</div>
        ) : (
          <form action="/api/quien" method="post" className="quien">
            {personas.map((p) => (
              <button key={p.id} name="persona" value={p.id} className="boton">
                <span>{p.name}</span>{p.role_label && <small>{p.role_label}</small>}
              </button>
            ))}
          </form>
        )}
      </div>
    </main>
  );
}
