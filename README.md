# Última Capital

Protótipo jogável, no navegador, de um battle royale tático. És o líder de uma equipa de três em Paris. Escolhes a carga antes de cair, o sítio, os contratos, a rota e a postura. O combate resolve-se sozinho. Não há mira.

Uma partida contra bots cabe numa pausa: o relógio do jogo anda cerca de 12 a 15 minutos, e só corre quando ages. A partida pausa na carga, no contacto e no Transbordo.

## Correr

```bash
npm install
npm run dev
```

Abre o endereço que o Vite mostrar (por norma `http://127.0.0.1:5173`). A partida começa no briefing da carga.

```bash
npm test
npm run sim
npm run build
npm run preview
```

`npm test` confirma a fórmula de confronto, o mapa e que várias partidas chegam a um vencedor. `npm run sim` joga 48 partidas sozinho e imprime duração, colocação e vitórias por tipo de carga.

Para repetir uma partida, o ecrã final mostra a semente. `?semente=21` na barra de endereço fixa o acaso. `?cena=mapa`, `combate`, `transbordo` ou `vitoria` abrem um ecrã já montado, só para desenvolvimento.

## Como se joga

1. **Carga.** Ligeira, equilibrada ou pesada, mais um utilitário. Mais peso sobe o E inicial, atrasa a rotação e tira slots de contrato.
2. **Queda.** Monumentos são zonas quentes. Bairros são mais calmos.
3. **No mapa.** Saquear, aceitar Caça, Ocupação ou Recolha, aguardar, ou clicar uma zona vizinha e escolher rio, telhados ou metro.
4. **Contacto.** Empurrar, flanquear, esperar ou recuar. A leitura diz se a postura rende; a fórmula decide o Δ.
5. **Transbordo.** Se um membro cai, escolhes uma linha de metro. Não há duelo. Cada membro só tem um.
6. **Círculo final.** A zona fecha em quatro fases. No aperto, o jogo diz em que monumento cai o último círculo.

No chão só há créditos, reservas, consumíveis e reforços. Não há armas.

## Afinar o balanço

Os números estão em [`src/config/balance.ts`](src/config/balance.ts): cargas, fórmula `P = 0,30E + 0,25S + 0,25A + 0,10M + 0,10R`, limiares de Δ, rotas, fecho da zona, saque, contratos, Transbordo e bots. O mapa e as ligações entre zonas estão em [`src/sim/world.ts`](src/sim/world.ts).

## Arte

O mapa é um esquema desenhado para o protótipo, não uma planta da cidade e não deriva de dados do OpenStreetMap. Os nomes (Torre Eiffel, Louvre, Arco do Triunfo, Notre-Dame, Sacré-Cœur, e os bairros à volta) são sítios no tabuleiro. Os pictogramas em `public/icons/` são originais, pensados para se lerem pequenos, e não são réplicas de edifícios.

Paleta: Papel `#F6EEDB`, Tinta `#032E58`, Sena `#3D8A98`, Ocre `#E2AE62`, Sage `#BDC7A5`, Ferrugem `#B85C38`.

## Publicar

O workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) publica o `dist` no GitHub Pages quando há push para `main`. No repositório, em Settings → Pages, a origem tem de ser **GitHub Actions**. O endereço fica `https://<utilizador>.github.io/UltimaCapital/`.
