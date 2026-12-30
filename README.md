# Rotina do Bebê

App web instalável (PWA) para registrar mamadas (peito e mamadeira), sono, fraldas e peso (com gráfico sobre a curva da OMS), com sincronização entre celulares via Supabase, onze temas e modo noturno.

- Sem build: HTML, CSS e JavaScript puros. Publicado pelo GitHub Pages.
- `temas.js`: nome e ilustração de cada tema, ícones e modo noturno. As cores ficam em `styles.css` (`[data-tema="..."]`). Fonte Nunito (licença OFL) em `fonts/`.
- `historico.js`: aba Histórico, com todos os registros mês a mês.
- `livro.js`: Livro do bebê (abre pela aba Bebê): identificação, família, gravidez, nascimento, testes, vacinas do SUS, consultas e memórias. Os dados ficam no perfil do bebê, nunca no repositório.
- `fotos.js`: galeria de fotos (abre pela aba Bebê). As imagens ficam num bucket privado do Supabase e no IndexedDB do celular, reduzidas e sem localização. **Nunca coloque fotos no repositório.**
- `config.js`: URL e chave *publishable* do Supabase (pode ficar pública; os dados são protegidos pelas regras RLS).
- `supabase.sql`: cria as tabelas e as regras de acesso. Rode no SQL Editor do Supabase.
- `fotos.sql`: cria a tabela e o espaço privado da galeria. Rode uma vez, depois do `supabase.sql`.
- Instalar no iPhone: abrir no Safari → Compartilhar → Adicionar à Tela de Início. No Android: Chrome → menu → Instalar app.
