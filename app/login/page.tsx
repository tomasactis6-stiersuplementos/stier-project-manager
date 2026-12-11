import { MarcaIcono } from "../(panel)/ui";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="login">
      <div className="tarjeta">
        <div className="marca"><span className="punto"><MarcaIcono /></span>Proyectos</div>
        <h1>Proyectos de STIER</h1>
        <p>Entrá con la contraseña que te pasaron.</p>
        {sp.error && <div className="aviso rojo" style={{ marginBottom: 14 }}>La contraseña no es correcta.</div>}
        <form action="/api/login" method="post" className="pila">
          <input type="password" name="password" placeholder="Contraseña" autoFocus required style={{ width: "100%" }} />
          <button className="boton primario" style={{ width: "100%" }}>Entrar</button>
        </form>
      </div>
    </main>
  );
}
