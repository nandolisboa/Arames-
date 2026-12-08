# Arames Brasil

Código-fonte do aplicativo Arames Brasil, organizado em pastas na raiz deste repositório.

## Desenvolvimento

- Instalar dependências: `bun install --frozen-lockfile`
- Validar formatação, tipos e testes: `bun run format:check && bun run lint && bun run test`
- Gerar build: `bun run build --base /Arames-/`

A publicação oficial do GitHub Pages é feita pelo workflow `.github/workflows/publicar-whatsapp-2.yml`. O ZIP de 08/12/2026 permanece como cópia de segurança. A migração do Supabase foi preservada; esta organização não altera banco nem dados.
