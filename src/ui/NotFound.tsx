import { Link } from "@tanstack/react-router"
import { PageIntro } from "./PageIntro"

export function NotFound() {
  return (
    <PageIntro title="Página não encontrada">
      Esse endereço não existe.{" "}
      <Link to="/" className="text-brand-strong hover:text-brand-deep underline">
        Montar uma marmita
      </Link>
    </PageIntro>
  )
}
