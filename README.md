# PokéLearn

Una aventura de lectura en español, hecha con React, TypeScript y PokéAPI.
Usa una cuenta de Google y Supabase para guardar el progreso. Sin publicidad ni límite de tiempo.

## Cómo se juega

1. La aventura comienza en Kanto. Aparece un Pokémon al azar de esa región,
   con su imagen y nombre. Cada forma alternativa cuenta por separado.
2. La niña o el niño arma el nombre tocando letras desordenadas, o lo escribe
   con el teclado si elige esa opción (se recuerda en el dispositivo). Se aceptan mayúsculas, minúsculas,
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

Al capturar un Pokémon hay un festejo con fanfarria, confeti y su grito
([PokéAPI/cries](https://github.com/PokeAPI/cries)); el botón **Escuchar su
grito** permite repetirlo. Los gritos son archivos OGG, que en iPhone requieren
iOS 18.4 o posterior.

**Medallas y compañero:** en **Mis capturas** se ven las medallas (una cada 10
capturas y otra al completar cada región) y al ganar una se anuncia en la
captura. Desde la ficha de un Pokémon capturado se puede elegir como compañero:
acompaña y anima durante la aventura. La elección se guarda en la cuenta.

**Medallas de gimnasio:** las ocho de Kanto. Con 3 Pokémon capturados del tipo
del gimnasio (por ejemplo, agua para Misty) se puede desafiar a su líder:
5 preguntas de repaso sobre esos Pokémon, con reintentos ilimitados. Las
medallas ganadas se guardan en la cuenta y se borran al reiniciar el progreso.

**Juegos** (usan los Pokémon capturados): memotest (desde 3 capturas),
completá la frase, ordená la oración, trazá las letras con el dedo, leé en voz
alta y batalla de lectura. Leer en voz alta necesita micrófono y un navegador
con reconocimiento de voz; el navegador puede enviar el audio a su proveedor y
a veces no entiende los nombres de Pokémon.

**Mi carnet:** nombre y avatar de la entrenadora, mapa de regiones y un mensaje
sorpresa de los padres (protegido por una multiplicación) que aparece al ganar
una medalla. Se guarda en la cuenta. Los resultados de los juegos no se guardan.

**Instalar en el celular:** desde el menú del navegador, «Agregar a la pantalla
de inicio» (en iPhone, desde Compartir en Safari). Sigue necesitando internet.

Las regiones siguen el orden de las generaciones de PokéAPI: Kanto, Johto,
Hoenn y las siguientes. Cada especie pertenece a la región principal de la
generación en que debutó; todas sus formas cuentan allí, incluso si una forma
es originaria de otra región. El indicador regional cuenta especies completas
(todas sus formas), mientras que el equipo cuenta formas individuales.

Cada cuenta tiene su propio progreso en Supabase y una copia local para guardar
capturas pendientes si falla la conexión. La app reintenta sincronizarlas; no
borres los datos del navegador ni cierres una ventana privada antes de que
termine la sincronización. En el primer acceso desde un dispositivo se necesita
conexión. Para cargar nuevos Pokémon y sus imágenes también se necesita PokéAPI.
Si se reinicia el progreso en otro dispositivo mientras hay cambios pendientes,
la app pide decidir cómo resolver el conflicto. Desde **Mi equipo** se puede
reiniciar el progreso, previa confirmación. El avance de una actividad sin
terminar no se guarda. Al terminar todas las regiones se muestra una celebración
y no se repiten Pokémon automáticamente.

Al iniciar sesión por primera vez en un navegador con capturas de una versión
anterior, se pregunta si se quieren incorporar a la cuenta. Las capturas
originales permanecen en el navegador aunque se decida no importarlas.

El equipo usa la ruta `#/equipo` y cada ficha usa `#/equipo/<identificador>`.
La página **Mis capturas** (`#/capturas`) muestra solo los Pokémon capturados,
agrupados por región, y sus fichas usan `#/capturas/<identificador>`. Las rutas son
compatibles con GitHub Pages: pueden abrirse directamente o recargarse sin un
servidor propio. Las fichas corresponden a la cuenta con sesión iniciada.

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

### Configurar Supabase y Google

1. En Supabase, creá o elegí un proyecto y ejecutá una sola vez, en el editor
   SQL y en este orden, [pokelearn.sql](supabase/pokelearn.sql) y
   [pokelearn-extras.sql](supabase/pokelearn-extras.sql). En el proyecto ya
   configurado para esta aplicación, las migraciones ya fueron aplicadas.
2. En Google Cloud, configurá la pantalla de consentimiento y creá un cliente
   OAuth de tipo aplicación web. Agregá como URI de redirección autorizada
   `https://<referencia-del-proyecto>.supabase.co/auth/v1/callback`.
   Si la aplicación de Google está en modo de prueba, agregá las cuentas de
   Google que vayan a usarla como usuarios de prueba.
3. En Supabase → Authentication → Sign In / Providers → Google, activá el
   proveedor y configurá el ID y el secreto del cliente de Google. El secreto
   solo se carga en Supabase: no lo escribas en el código ni lo publiques.
4. En Supabase → Authentication → URL Configuration, configurá la Site URL
   como `https://gabrielpaoli.github.io/pokelearn/` y agregá esa dirección y
   `http://localhost:5173/` a las Redirect URLs. Agregá también la URL local
   exacta que uses si el puerto o el host son distintos.
5. Creá un archivo `.env.local` en la raíz con la URL del proyecto y su clave
   **publishable** (o `anon` heredada), disponibles en Connect / API Keys:

   ```dotenv
   VITE_SUPABASE_URL=https://<referencia-del-proyecto>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<clave-publicable>
   ```

   Ambas se incluyen en el código del navegador y no son secretas. No uses
   claves `secret` ni `service_role`: las funciones de la base autorizan la
   cuenta autenticada y bloquean el acceso directo a la tabla.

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
Las imágenes de PokéAPI usan el CDN de jsDelivr para aprovechar su caché de
navegador de siete días; si el CDN no carga un sprite, la app intenta la URL
original de PokéAPI.
La colección carga el catálogo completo desde la API GraphQL de PokéAPI;
si falla, las capturas guardadas siguen disponibles y se puede reintentar.

## Publicar en GitHub Pages

1. Subir el proyecto a la rama `main` del repositorio de GitHub.
2. En **Settings → Secrets and variables → Actions → Variables**, crear
   `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` con los mismos valores
   públicos usados localmente. Sin ellas la publicación falla para evitar subir
   una app sin configuración.
3. En **Settings → Pages → Build and deployment**, elegir **GitHub Actions**.
4. El workflow [deploy.yml](.github/workflows/deploy.yml) ejecuta las pruebas,
   compila y publica automáticamente con cada push a `main`. También puede
   ejecutarse manualmente desde **Actions → Deploy to GitHub Pages**.
5. Para este repositorio, la dirección será
   `https://gabrielpaoli.github.io/pokelearn/`.

Vite genera rutas relativas (`base: './'`), por lo que la app funciona en el
subdirectorio del repositorio sin configurar un dominio ni un backend.
Si usás otra rama principal, actualizá `branches` en el workflow.

## Créditos

Datos y arte oficial servidos por PokéAPI. Pokémon pertenece a Nintendo,
Game Freak y Creatures. Proyecto educativo no oficial ni afiliado.
