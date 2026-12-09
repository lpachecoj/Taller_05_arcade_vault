# Game jam: SALTO ORBITAL

- **Tema:** "SALTO ORBITAL - ARCADE"
- **Fecha:** 2026-12-07

## Ficha común

| Campo     | Valor                                                                             |
| --------- | --------------------------------------------------------------------------------- |
| id        | `salto-orbital`                                                                   |
| Título    | SALTO ORBITAL                                                                     |
| Categoría | ARCADE                                                                            |
| Concepto  | Una sonda salta entre órbitas para no chocar con los asteroides que las recorren. |

## Comparativa

Puntuación de 1 a 5 (en esfuerzo, 5 = poco).

| Archivo                      | Enfoque              | Cat.   | Color   | Mecánica                                                          | Encaje técnico | Variedad | Leaderboard | Esfuerzo | Originalidad |
| ---------------------------- | -------------------- | ------ | ------- | ----------------------------------------------------------------- | -------------- | -------- | ----------- | -------- | ------------ |
| `01-anillos-concentricos.md` | Anillos concéntricos | ARCADE | magenta | Supervivencia en 4 órbitas fijas, recogiendo esquirlas            | 5              | 4        | 4           | 5        | 3            |
| `02-cadena-de-planetas.md`   | Cadena de planetas   | ARCADE | yellow  | Saltar entre 2 órbitas y lanzarse al planeta siguiente            | 4              | 5        | 4           | 3        | 4            |
| `03-restaurar-anillos.md`    | Restaurar anillos    | ARCADE | cyan    | Encender todos los tramos contra reloj, pudiendo invertir el giro | 5              | 4        | 5           | 4        | 4            |

## Diferencias principales

| Aspecto   | Variante 1        | Variante 2                   | Variante 3                   |
| --------- | ----------------- | ---------------------------- | ---------------------------- |
| Controles | `↑` `↓`           | `↑` `↓` `Espacio` (lanzarse) | `↑` `↓` `Espacio` (invertir) |
| Pantalla  | Fija              | Ascenso sin fin              | Fija, por niveles            |
| Vidas     | 3                 | Sin vidas                    | 3                            |
| Fin       | Sin vidas         | Choque, derrumbe o salida    | Sin vidas (choque o reloj)   |
| Habilidad | Reflejos y riesgo | Puntería y ritmo             | Planificar la ruta           |

## Recomendación

**Variante 1, anillos concéntricos.**

- Es la más fiel a lo pedido: saltar entre órbitas para esquivar asteroides, sin mecánicas añadidas.
- Es la de menor esfuerzo y menor riesgo de ajuste.
- Se entiende en segundos con dos teclas.

Si se busca más profundidad en el leaderboard, la variante 3 es la mejor alternativa por un coste algo mayor. La variante 2 es la más distinta, pero la ventana de lanzamiento y la cámara necesitan más ajuste.

Las puntuaciones y los valores de dificultad son estimaciones de diseño; ninguna variante se ha prototipado.

## Siguiente paso

1. Revisar las specs.
2. Mover la elegida a `specs/NN-juego-salto-orbital.md` (siguiente número libre).
3. Poner el número en el título y en el comentario de la migración, y aprobar el Status.
4. Implementarla con `/spec-impl`.
