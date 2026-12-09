# Game jam: ABISMO NEÓN

- **Tema:** "el fondo del mar"
- **Fecha:** 2026-12-07

## Ficha común

| Campo    | Valor                                                                                                           |
| -------- | --------------------------------------------------------------------------------------------------------------- |
| id       | `abismo-neon`                                                                                                   |
| Título   | ABISMO NEÓN                                                                                                     |
| Concepto | Una fosa oceánica a oscuras donde la única luz es la bioluminiscencia: perlas, criaturas y peces farol en neón. |

## Comparativa

Puntuación de 1 a 5 (en esfuerzo, 5 = poco).

| Archivo                   | Enfoque           | Cat.    | Color   | Mecánica                                                | Encaje técnico | Variedad | Leaderboard | Esfuerzo | Originalidad |
| ------------------------- | ----------------- | ------- | ------- | ------------------------------------------------------- | -------------- | -------- | ----------- | -------- | ------------ |
| `01-inmersion-y-botin.md` | Inmersión y botín | ARCADE  | green   | Recoger perlas y subirlas antes de agotar el oxígeno    | 5              | 5        | 5           | 4        | 3            |
| `02-defensa-por-sonar.md` | Defensa por sonar | SHOOTER | magenta | Disparar a oscuras, revelando con un sonar que enfurece | 5              | 2        | 5           | 4        | 4            |
| `03-duelo-de-faroles.md`  | Duelo de faroles  | VERSUS  | yellow  | Pastorear alevines con luz contra un rival              | 4              | 5        | 3           | 2        | 5            |

## Recomendación

**Variante 1, inmersión y botín.**

- Cubre `ARCADE`, que no tiene ningún juego jugable.
- El botín multiplicado por la carga da marcas muy distintas entre jugadores, bueno para el leaderboard.
- Reglas simples y sin IA compleja.

La variante 3 es la más original y cubre `VERSUS`, pero equilibrar la IA cuesta más. La variante 2 repite `SHOOTER`, que ya tiene Asteroids.

Las puntuaciones son estimaciones de diseño; ninguna variante se ha prototipado.

## Siguiente paso

1. Revisar las specs.
2. Mover la elegida a `specs/NN-juego-abismo-neon.md` (siguiente número libre).
3. Poner el número en el título y en el comentario de la migración, y aprobar el Status.
4. Implementarla con `/spec-impl`.
