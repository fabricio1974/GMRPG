# GMRPG — Os Trabalhos de Ícaro

Painel interativo de campanha de RPG de mesa com estética **Códice do Egeu** (modo escuro cinematográfico para PC + modo pergaminho claro), mantendo 100% de compatibilidade com a sincronização em tempo real do Mestre.

## Estrutura
- `index.html` — Aplicação principal (mesa ao vivo, ficha, crônica, mapa SVG da Mani, família, conhecidos, quadro de pistas com fios, visualizador 3D de documentos, calendário, almanaque, bandeja de dados, combate e efeitos de clima).
- `styles/codex.css` — Design System modular (*Códice do Egeu v2*).
- `scripts/codex.js` — Navegação lateral para PC, alternância de tema (Noturno / Pergaminho) e utilitários visuais.

## Dados ao vivo
- O painel lê e grava a tabela `gmrpg_docs` no Supabase (`scripts/supa-db.js`), com atualização em tempo real.
- O jogador grava só em `rolls`, `inbox`, `notes`, `choices`, `requests`, `actions`, `clues`, `links` e `sync` (RLS).
- O Mestre grava qualquer doc com `tools/mestre.py` (RPC `gmrpg_mestre`, chave fora do repositório).
- Imagens da campanha ficam em `assets/camp/`.
