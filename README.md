# Neural Labs

Un curso interactivo para entender las redes neuronales: de una sola neurona a reconocer dígitos, conducir coches, entender cómo funcionan los modelos de lenguaje y trabajar con un agente como Claude Code. **Español e inglés**, con ejercicios visuales y entrenamiento real en el navegador.

## Abrir el curso sin instalar nada

1. Descarga el repositorio: **Code → Download ZIP**.
2. Descomprime el ZIP.
3. Abre **[Neural-Labs.html](Neural-Labs.html)** con doble clic en un navegador actualizado.

Ese único archivo incluye el curso completo, ambos idiomas y los datos de entrenamiento. **Funciona sin servidor, sin Node.js y sin internet.** Puedes copiarlo a otro ordenador. En GitHub, el enlace al HTML muestra su código; descarga el archivo para ejecutarlo.

## Qué puedes explorar

| Capítulo | Experimento |
| --- | --- |
| **01 · Perceptrones** | Ajusta pesos y sesgo para NAND y OR, descubre el límite de una recta con XOR y resuélvelo con una red. |
| **02 · Dígitos** | Entrena una red con números escritos a mano, mira cómo cambian sus pesos y ponla a prueba con dibujos tuyos. |
| **03 · Autoencoder** | Comprime un dibujo en pocos números, reconstrúyelo y comprueba qué se pierde cuando quedan menos. |
| **04 · Superresolución** | Amplía imágenes con una red y compáralas con el original: suele acertar más, pero el detalle puede ser inventado. |
| **05 · Algoritmos genéticos** | Haz evolucionar listas de flechas hasta salir de un laberinto: puntuar, elegir, mezclar y cambiar un poco. |
| **06 · Coches** | Seis números entran y dos decisiones salen. Prueba 24 redes, copia las mejores y llévalas a una pista nueva. |
| **07 · Tokens** | Mira cómo el texto se convierte en números, construye el diccionario contando parejas y compara cuánto ocupa una frase. |
| **08 · Siguiente token** | Entrena una red que adivina lo que sigue, genera texto con ella y explora los números que aprende para cada token. |
| **09 · Atención** | Averigua por qué una ventana corta pierde la pista y mira a quién presta atención cada token. |
| **10 · Del modelo al asistente** | Enseña a un modelo a responder y comprueba que, si se premia dar la razón, aprende a darla aunque sea falso. |
| **11 · Pensar antes de responder** | Sigue la bola del trile: escribir los pasos permite calcular más, gasta más y arrastra un error si lo hay. |
| **12 · Herramientas y agentes** | Haz de programa y ejecuta lo que pide el modelo, cuélale una orden en lo que lee y recorre el bucle de un agente. |
| **13 · Caché y coste** | Mira qué se guarda entre pasos y peticiones, rompe la caché cambiando una hoja y compara la factura. |
| **14 · El arnés** | El mismo encargo en un chat y en un agente. Añade piezas alrededor del modelo y mira qué puede hacer con cada una. |
| **15 · Skills y MCP** | Compara un encargo con y sin la skill, mejora la descripción que decide si se abre y conecta una herramienta con permiso. |
| **16 · La memoria** | Llena la mesa del modelo, recupera una nota de otro día y usa índices para traer solo lo necesario. |
| **17 · Los subagentes** | Reparte misiones entre ayudantes con su propia mesa y compárala con la de un agente que trabaja solo. |
| **18 · El esfuerzo** | Busca el error de una factura y compara cuánto tarda, cuesta y comprueba cada nivel, con medidas reales de Claude Opus 5.5 en Claude Code. Las facturas son inventadas; el kit para repetir las medidas está en `effort/measure/`. |
| **19 · Confiar y controlar** | Distingue una nota que se puede ignorar de una llave que no, elige permisos y sigue qué datos salen de tu ordenador. |
| **20 · Trabajar con un agente** | Completa un encargo, corrige el plan, pide pruebas de un «hecho» y decide qué se puede deshacer. |

Cada taller se recorre en pocas escenas, termina con tres ideas y guarda el detalle técnico en «Para saber más». No hace falta saber programar: los ejemplos son de oficina, casa y vida diaria. En los capítulos 11 a 17, 19 y 20, las respuestas y cifras son ilustrativas; el 13 las calcula con precios reales de octubre de 2026.

Usa **ES / EN** para cambiar el idioma. Los cálculos ocurren en tu navegador. Exporta tus experimentos para llevarlos a otro equipo o entre la web y el archivo portable.

### Charlas y fe de erratas

Este curso acompaña una serie de charlas en vídeo: [IA 01 · Introducción a redes neuronales](https://www.youtube.com/watch?v=lE2Z-ayxwzU), [IA 02 · Imágenes, algoritmos genéticos y coches](https://www.youtube.com/watch?v=jS0QtadL5fo), [IA 03 · Tokens, embeddings y atención](https://www.youtube.com/watch?v=wP1iQaprQ8s) e [IA 04 · Razonamiento, herramientas, caché y arnés](https://www.youtube.com/watch?v=X4obf9aygwY). Las correcciones y aclaraciones de lo que se dijo en directo, con enlace al minuto exacto, están en la **[fe de erratas](docs/FE-DE-ERRATAS.md)**.

### Los coches dentro de Unity

La carpeta **[`unity-cars/`](unity-cars/README.md)** contiene un proyecto Unity 2D en C# para ver cómo se ejecuta una red neuronal dentro de un juego y cómo se guardan y cargan sus pesos. Incluye entrenamiento genético, un inspector visual y dos JSON legibles: descripción de la red y parámetros. Empieza por la [guía explicativa](unity-cars/docs/COMO-FUNCIONA.md). Abre esa carpeta en Unity 6000.6.2f1; permite compilar para Windows y Android. Es un ejercicio adicional al curso del navegador.

## Modificar el proyecto

Necesitas Node.js 20 o posterior:

```sh
npm ci
npm run build
npm test
```

El build actualiza `Neural-Labs.html` y genera la versión web en `public/`. Para servir esta última, ejecuta `npm start` y abre **http://127.0.0.1:5200/**.

| Carpeta | Contenido |
| --- | --- |
| `course/`, `digits/`, `autoencoder/`, `superresolution/`, `maze/`, `cars/`, `tokens/`, `predictor/`, `attention/`, `assistant/`, `reasoning/`, `tools/`, `cache/`, `harness/`, `skills/`, `memory/`, `subagents/`, `effort/`, `control/`, `practice/` | Los veinte capítulos y sus datos. |
| `shell/`, `i18n/` | Portada, navegación, estilos comunes y traducciones. |
| `scripts/` | Generación del HTML portable, build web, servidor y lanzadores. |
| `tests/` | Pruebas del curso; el taller de coches también tiene `cars/tests/`. |
| `docs/` | [Instrucciones técnicas, datos y publicación](docs/DEVELOPMENT.md). |

Edita las fuentes y regenera el HTML; no edites el archivo generado directamente. Incluye el HTML actualizado en los commits que cambien el curso.

## English

An interactive course about neural networks, from a single neuron to handwritten digits, self-driving cars and next-word prediction. Switch between **English and Spanish** using **EN / ES**.

**No installation:** download the repository ZIP, extract it and double-click **`Neural-Labs.html`**. The single file contains all twenty chapters, training data and training code. It works offline, with no server or Node.js required. Each workshop takes a few short scenes, ends with three ideas and keeps the technical detail under “Learn more”. No programming is needed, and the examples come from the office, home and daily life.

- **Chapters 1–6:** neurons, handwritten digits, image compression and super-resolution, genetic algorithms and cars that learn to drive.
- **Chapters 7–11:** tokens, next-token prediction, attention, how a model becomes an assistant and why writing the steps helps.
- **Chapters 12–17:** tools and agents, caching and cost, the agent harness, skills and MCP, memory and subagents.
- **Chapters 18–20:** effort levels measured with real runs, permissions and data, and how to work with an agent.

Answers and figures in chapters 11–17, 19 and 20 are illustrative; chapter 13 uses real October 2026 prices.

**Talks and errata:** the course accompanies a video series ([AI 01](https://www.youtube.com/watch?v=lE2Z-ayxwzU), [AI 02](https://www.youtube.com/watch?v=jS0QtadL5fo), [AI 03](https://www.youtube.com/watch?v=wP1iQaprQ8s), [AI 04](https://www.youtube.com/watch?v=X4obf9aygwY)). Corrections and clarifications, linked to the exact minute, are in the [errata](docs/FE-DE-ERRATAS.md#errata-english).

**Development:** with Node.js 20+, run `npm ci`, `npm run build` and `npm test`. The build updates the portable HTML and creates `public/`. Use `npm start` to serve the web version locally. Source code is organized by chapter; build tools live in `scripts/`.

**Unity companion:** [`unity-cars/`](unity-cars/README.md) is a separate 2D C# project for Unity 6000.6.2f1. Inspect inference, train by selection and mutation, and save/reload the network description and parameters as two readable JSON files. Start with the [explanatory guide](unity-cars/docs/COMO-FUNCIONA.md#english). It runs in the Unity Editor and builds for Windows and Android.

## Licencias · Licenses

Código: **[MIT](LICENSE)**. Imágenes MNIST y su adaptación: **CC BY-SA 3.0**, de Yann LeCun, Corinna Cortes y Christopher J. C. Burges. Consulta la [procedencia y atribución](digits/data/PROVENANCE.md).
