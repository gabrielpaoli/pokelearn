# PokéLearn

Una aventura de lectura en español, hecha con React, TypeScript y PokéAPI.
Sin cuentas, servidor propio, publicidad ni límite de tiempo.

## Cómo se juega

1. La aventura comienza en Kanto. Aparece un Pokémon al azar de esa región,
   con su imagen y nombre. Cada forma alternativa cuenta por separado.
2. La niña o el niño escribe el nombre. Se aceptan mayúsculas, minúsculas,
   espacios y letras sin tilde. Los signos especiales son opcionales:
   `Nidoran` sirve para `Nidoran♀`, y `Mr Mime` para `Mr. Mime`.
3. Al acertar, aparece su descripción en español y su ficha: color, tipos,
   número de Pokédex, altura, peso y generación; también categoría y hábitat
   cuando PokéAPI los proporciona.
4. Responde cuatro preguntas de opciones elegidas al azar: dos sobre color,
   tipo, número o altura y dos sobre peso, generación, categoría o hábitat.
   Solo se pregunta por datos presentes en la ficha. Puede volver a leerla y
   reintentar con pistas todas las veces que necesite.
5. Al acertar la última pregunta, captura al Pokémon y se suma a **Mi equipo**.
   En esa página aparecen todos los Pokémon y sus formas, agrupados por región.
   Los que todavía no capturó se ven en gris y no permiten abrir su ficha; al
   elegir uno capturado se abre su ficha en una página aparte. No vuelve a aparecer esa forma; las demás formas de la misma
   especie sí pueden aparecer. Al completar la región se avanza a la siguiente.

Las regiones siguen el orden de las generaciones de PokéAPI: Kanto, Johto,
Hoenn y las siguientes. Cada especie pertenece a la región principal de la
generación en que debutó; todas sus formas cuentan allí, incluso si una forma
es originaria de otra región. El indicador regional cuenta especies completas
(todas sus formas), mientras que el equipo cuenta formas individuales.

El progreso se guarda localmente en el navegador al completar cada Pokémon.
Al recargar se recupera el equipo y continúa por la primera región
incompleta. No se sincroniza entre dispositivos ni navegadores y puede perderse
si se borran los datos del sitio o se usa navegación privada. El avance de una
actividad sin terminar no se guarda. Desde **Mi equipo** se puede reiniciar
el progreso, previa confirmación. Al terminar todas las regiones se muestra
una celebración y no se repiten Pokémon automáticamente.

El equipo usa la ruta `#/equipo` y cada ficha usa `#/equipo/<identificador>`,
compatibles con GitHub Pages: pueden abrirse directamente o recargarse sin un
servidor propio. Cada ficha muestra los datos guardados en ese navegador.

El color proviene de la clasificación de la Pokédex, no necesariamente de
todos los colores del dibujo. Si falta la descripción en español, se indica
explícitamente y las preguntas siguen basadas en los datos de la ficha.
Para formas alternativas, el nombre que se escribe, el número de Pokédex, el
color, la descripción, la categoría, el hábitat y la generación corresponden a
la especie; el tipo, la altura y el peso corresponden a la forma elegida.
PokéAPI clasifica algunas especies como de hábitat «raro», que no describe un
lugar: en esos casos se omite el hábitat. Si falta su imagen, se muestra la imagen de su
forma habitual con una aclaración, cuando está disponible. Si no hay nombre de
la forma en español, se utiliza su identificador de PokéAPI.

## Desarrollo

Requiere Node.js **22.22.2 o superior** (se recomienda Node.js 24) y npm.

```bash
npm ci
npm run dev
```

Abrir la URL que muestra Vite, normalmente `http://localhost:5173`.

```bash
npm test         # pruebas de escritura, preguntas, recorrido y errores
npm run build    # comprobación de tipos y compilación en dist/
npm run preview  # probar la compilación localmente
```

Se necesita conexión a Internet para cargar los datos e imágenes de
[PokéAPI](https://pokeapi.co/). Las fuentes web tienen alternativas locales.
Si falla la API, se muestra un mensaje con un botón para reintentar.
La colección carga el catálogo completo desde la API GraphQL de PokéAPI;
si falla, las capturas guardadas siguen disponibles y se puede reintentar.

## Publicar en GitHub Pages

1. Subir el proyecto a la rama `main` del repositorio de GitHub.
2. En **Settings → Pages → Build and deployment**, elegir **GitHub Actions**.
3. El workflow [deploy.yml](.github/workflows/deploy.yml) ejecuta las pruebas,
   compila y publica automáticamente con cada push a `main`. También puede
   ejecutarse manualmente desde **Actions → Deploy to GitHub Pages**.
4. Para este repositorio, la dirección será
   `https://gabrielpaoli.github.io/pokelearn/`.

Vite genera rutas relativas (`base: './'`), por lo que la app funciona en el
subdirectorio del repositorio sin configurar un dominio ni un backend.
Si usás otra rama principal, actualizá `branches` en el workflow.

## Créditos

Datos y arte oficial servidos por PokéAPI. Pokémon pertenece a Nintendo,
Game Freak y Creatures. Proyecto educativo no oficial ni afiliado.
