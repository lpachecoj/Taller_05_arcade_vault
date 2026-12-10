---
name: spec-impl-game
description: Implementa una spec aprobada igual que /spec-impl y, al terminar el último paso, lanza el agente skin-designer, indicándole el id del juego implementado, en la misma rama para auditar y completar las skins neón, retro y clásico de ese juego. Solo la invoca el usuario.
disable-model-invocation: true
argument-hint: <NN-spec-name>
allowed-tools: Read, Glob, Grep, Edit, Write, Agent, AskUserQuestion, Bash(git status:*), Bash(git branch:*), Bash(git checkout:*), Bash(git log:*), Bash(git diff:*), Bash(git stash:*), Bash(git add:*), Bash(git commit:*), Bash(git show:*), Bash(cat:*), Bash(ls:*)
---

# /spec-impl-game — Implementa una spec y completa las skins

Variante de `/spec-impl`: implementa la spec aprobada paso a paso y, al terminar el último paso, lanza el agente `skin-designer` sobre el juego implementado, en la misma rama. Responde siempre en español.

## Contexto de sesión

Estado del repositorio:
!`git status --short`

Rama actual:
!`git branch --show-current`

Specs disponibles:
!`ls specs/ 2>/dev/null || echo "No existe la carpeta specs/"`

Configuración del flujo:
!`cat specs/.spec-config.yml 2>/dev/null || echo "Sin archivo de configuración: AutoCreateBranch: true, AutoCommitSteps: false"`

---

## Instrucciones

El argumento recibido es: `$ARGUMENTS`

### Fases 1 a 4 — Implementación (delegadas en /spec-impl)

`/spec-impl` no se puede invocar con `Skill` (tiene `disable-model-invocation`), así que no la copies: léela y síguela.

1. Lee con `Read` el archivo `SKILL.md` de la skill `spec-impl` de usuario: `~/.claude/skills/spec-impl/SKILL.md` (resuelve `~` a la carpeta del usuario; en Windows, `C:\Users\<usuario>\.claude\skills\spec-impl\SKILL.md`).
2. Si no existe, detente y avisa de que `/spec-impl` no está instalada. No improvises otro flujo.
3. Sigue sus **Fases 1 a 4 al pie de la letra** (identificar la spec, validar estado Aprobado, rama `spec-NN-slug`, implementación paso a paso con pausas), usando `$ARGUMENTS` y el contexto de sesión de arriba. Se aplican todas sus reglas y paradas: si la spec no está aprobada, falta, hay ambigüedad sin resolver o el usuario detiene el proceso, **termina ahí y no pases a la Fase 5**.
4. Respeta `AutoCommitSteps` de `specs/.spec-config.yml` (por defecto, no hacer commits).

### Fase 5 — Skins (solo si las fases 1 a 4 terminaron)

Se ejecuta únicamente cuando el último paso del plan está implementado y el usuario lo ha aceptado. No pidas confirmación para lanzarla: es el propósito de este comando.

**Obtén primero el id del juego** (`<game-id>`), porque el agente `skin-designer` no hace nada sin él:

1. Búscalo en la spec implementada (`specs/NN-slug.md`) y confírmalo en `lib/games/registry.ts`: debe ser la clave de la entrada de registro que la spec añadió o modificó (el mismo `id` que `GAMES` y `/juegos/<id>/jugar`).
2. Si la spec no añade ni modifica ningún juego jugable del registro, no hay skins que completar: omite la fase, dilo y pasa al Cierre.
3. Si hay varios ids o es ambiguo, pregunta al usuario con `AskUserQuestion`. Si la spec afecta a varios juegos, lanza el agente una vez por id, de uno en uno.

Lanza `Agent` con `subagent_type: "skin-designer"` y un prompt como este (sustituye `NN-slug` y `<game-id>`):

> Juego objetivo: `<game-id>`.
>
> Acabo de implementar la spec `specs/NN-slug.md` en la rama `spec-NN-slug`. Audita las skins neón, retro y clásico **solo del juego `<game-id>`** (no revises los demás) y completa lo que falte siguiendo tu definición.
>
> Excepciones a tu definición para esta ejecución:
>
> - **No crees una rama nueva.** Trabaja en la rama actual `spec-NN-slug` (anula el paso 5.1 de tu sección Implementación).
> - No hagas commits, push ni pull requests.
> - No modifiques `specs/NN-slug.md`: es la spec del juego, no la de skins.

Cuando el agente termine, muestra al usuario su salida: tabla de auditoría antes/después, ruta de la spec de skins, archivos modificados, resultado de cada verificación (tsc, lint, build, contraste, navegador) y lo que no se pudo verificar.

### Cierre

Termina con este recordatorio:

```
✅ Spec implementada y skins de <game-id> revisadas en la rama spec-NN-slug (sin commits).

Siguientes pasos:
  1. Verifica los criterios de aceptación de la spec del juego y de la spec de skins.
  2. Actualiza el Status de las specs a "Implementada" donde corresponda.
  3. Revisa el diff, haz commit y abre el pull request a main.
```
