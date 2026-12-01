# App de relevamiento de señalización vertical (DNV / MTOP)

## Para qué es
Reemplaza la planilla en papel que se llena en ruta. La app se instala en la tablet (es una app web instalable, funciona sin señal) y exporta las láminas a PDF y DXF iguales a las que hoy se dibujan en la oficina.

## Lo que ya está decidido
- **Planilla:** igual a la de la Ruta 19 (0k000–26k000 A): A4 vertical, columnas Km · lat. · Izquierda · Derecha · lat. · OBS., 14 filas por lámina, filas de PK y el rótulo del MTOP abajo.
- **Km:** se carga como lo escriben (13.250 ó 13+1040) y la app ordena las filas sola.
- **Columnas lat.:** son para las señales sobre el camino lateral, por ejemplo un PARE.
- **Letras de acción:** N Nuevo, T Cambiar todo, R Retirar, P Cambiar poste, CH Cambiar chapa (confirmado). Puede haber más: se agregan en el momento con el botón "+ nueva" junto a las letras, o desde "Editar letras".
- **Veletas:** se dibujan en espejo a cada lado; el texto ("4 Veletas / Alcantarilla") va al costado.
- **DXF:** cada señal es un bloque con el nombre de su código (R-7, P-1a, VEL…), dibujado con rellenos de color (SOLID) y trazos con ancho; las señales van centradas en su casillero (también en el PDF). El valor variable (45, nº de ruta) va como texto aparte en la capa VALOR.
- **Catálogo:** basado en la Norma de Señalización Vertical DNV-MTOP (1999), más veletas, chevrones, PK, placas y señales personalizadas.
- **Dibujar la silueta** (círculo, rombo, triángulo, rectángulo) filtra el catálogo por familia.
- **Escritura a mano:** el Km y los comentarios se escriben con el lápiz, usando el reconocimiento de escritura propio del iPad (Scribble) o de Android.
- **Láminas en planta** (empalmes, intercambiadores): por ahora se siguen dibujando a mano en CAD.

## Pendiente
- La lista de retoques del usuario.
- Catálogo real: el usuario va a pasar el catálogo de bloques CAD (un bloque por señal, con sus dimensiones). Plan: usar esos bloques tal cual en el DXF, sacar de ahí los dibujos para la pantalla y el PDF, y poner las dimensiones en OBS. cuando corresponda. También va a pasar un ejemplo de la letra (tipografía) que usan en la planilla CAD para cambiarla.
- (antes) Catálogo real: el usuario va a pasar la Norma de Señalización Vertical que usan (y si puede la biblioteca de bloques CAD). Por señal: código, nombre, texto fijo o variable, medidas posibles según el tipo. La app debe ofrecer solo las medidas de esa señal y pedir texto solo si es variable.
- Láminas tipo (zona escolar, puente angosto, etc.): "Insertar lámina tipo" + Km de referencia -> carga sus señales en posición; luego se editan una a una. Poder crear/modificar láminas tipo propias. Falta: las láminas tipo reales (PDF/foto con señales y distancias) y confirmar si las distancias son siempre respecto a un punto y en ambos sentidos.
- Láminas en planta (empalmes): propuesta "Lámina en planta" con fondo dibujado a mano con el lápiz o un PDF/imagen cargado (plano del CAD o captura de mapa); arrastrar señales del catálogo encima, girarlas y anotarlas. Sale como lámina 00 en el PDF; en el DXF los trazos y las señales como bloques. Falta: de dónde saldría el PDF de fondo (CAD a escala o captura).
- Revisar el nombre del proyecto: en la DNV sigue ciertas instrucciones (el usuario las va a explicar).
- Para más adelante (no urgente): convertir proyectos viejos (PDF o DXF de CAD) a respaldo .json para abrirlos en la app.


## Publicación
- Publicada en https://senalizacion-vertical.vercel.app (Vercel, proyecto "senalizacion-vertical", cuenta del usuario). Para actualizar: nuevo deploy a producción con los archivos de esta carpeta; el iPad se actualiza solo al abrirla con internet.
- jsPDF se carga desde cdn.jsdelivr.net y queda guardado para usar sin conexión.

## Drive
- Todo va en la carpeta "App Señalización Vertical" del Drive del usuario. Solo 3 archivos: "NOTAS - lo que ya decidimos y pendientes.md", "senal-app (codigo de la app).zip" y el Google Doc "Manual de uso - App de señalización". Al actualizar, subir la versión nueva y mandar la vieja a la papelera (el usuario pidió no acumular archivos obsoletos).

## Manual de uso
- Manual en Claude Docs: https://claude.ai/artifact/DxTGhpHaLza326SES8Jy1t (también como MANUAL.md en esta carpeta, en Drive y en el proyecto).

## Archivos
index.html, app.js (pantalla, PDF, CSV), dibujos.js (dibujo de cada señal), dxf.js (exportación a CAD), catalogo.js (señales), sw.js (modo sin conexión), manifest.webmanifest, iconos. jsPDF se carga desde el CDN.
