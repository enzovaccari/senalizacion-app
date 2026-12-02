# Manual de uso · App de relevamiento de señalización

La app reemplaza la planilla de papel. En ruta cargas cada señal en la tablet y en la oficina exportas las láminas listas en PDF y en CAD (DXF), con el mismo formato de siempre: Km · lat. · Izquierda · Derecha · lat. · OBS.

Dirección de la app: [senalizacion-vertical.vercel.app](https://senalizacion-vertical.vercel.app)

Lo que cargas queda guardado solo en esa tablet y funciona sin señal de internet.

## 1. Instalarla en el iPad

Se instala una sola vez desde Safari y después se abre como cualquier app.

1. Abre [senalizacion-vertical.vercel.app](https://senalizacion-vertical.vercel.app) en **Safari** (no en Chrome).
2. Toca **Compartir** (el cuadrado con la flecha hacia arriba).
3. Toca **Agregar a inicio** (ícono del cuadradito con el +).
4. Si aparece **Abrir como app web**, déjalo activado y toca **Agregar**.
5. Abre la app desde el ícono amarillo **Señalización**, con internet la primera vez: así guarda todo lo que necesita para funcionar después sin señal.

Usa siempre el ícono, no Safari: los datos quedan guardados dentro de la app instalada. Cuando haya una versión nueva, se actualiza sola al abrirla con internet y no se pierde nada de lo cargado.

## 2. Crear el proyecto

Cada tramo que relevas es un proyecto. Arriba, en la lista verde, eliges en cuál estás trabajando.

1. Toca **Proyecto** (arriba a la derecha).
2. Si es un tramo nuevo, toca **+ Nuevo proyecto**.
3. Completa los datos:
   - **Nombre corto:** el que ves en la lista, por ejemplo "R19 0-26 A".
   - **Ruta, Desde, Hasta y Sufijo:** con esto se arma solo el título de las láminas, por ejemplo "Ruta 19 - 0k000 - 26k000 A".
   - **Rótulo de las láminas:** nombre y fecha de Proyecto, Supervisión y Ejecución, y el Lic/OT.
   - **Primera lámina:** déjala en 1 si la lámina 00 es una en planta que dibujan aparte.
4. Toca **Guardar proyecto**.

Puedes volver a esta pantalla cuando quieras para corregir el rótulo. Los cambios se aplican la próxima vez que exportes.

## 3. Cargar una señal en ruta

A la izquierda está el formulario y a la derecha se arma la planilla. Cada señal que guardas aparece en su fila, ordenada por Km.

1. **Km:** escríbelo como en la planilla de papel, por ejemplo 13.250 o 13+1040. Con el Apple Pencil puedes escribirlo a mano en el campo y el iPad lo pasa a texto. Los botones −100 … +100 corrigen de a metros.
2. **Lado:** lat. Izq, Izquierda, Ambos, Derecha o lat. Der.
3. **Señal:** toca el recuadro y elige del catálogo. Para encontrarla rápido:
   - dibuja la silueta en el recuadro punteado (círculo, rombo, triángulo o rectángulo) y el catálogo muestra solo esa familia;
   - o escribe el código o el nombre en el buscador (P-24, curva, pare);
   - o tócala en la fila de **usadas recientemente**, debajo del recuadro.
4. **Valor en la señal:** lo que va dibujado adentro, por ejemplo 60 en una de velocidad, 18 t en una de peso, 4.20 m en la de altura máxima o el número de ruta.
5. **Girar / espejar** (opcional): **⟲ 90°** y **⟳ 90°** giran de a un cuarto de vuelta; en el casillero de grados puedes poner cualquier ángulo (45, 30…). **⇋ Espejar** da vuelta el pictograma; no aparece en las señales con texto o número. **Normal** la deja como estaba. La vista previa muestra cómo queda, y así sale en el PDF y en el CAD.
6. **Medidas:** por ejemplo 2.40 x 1.20. Solo van a la columna OBS. en las pantallas rectangulares, la placa "Días de escuela" y las informativas (el título del campo lo avisa). En rombos, circulares, chevrones y veletas la medida no sale en la planilla.
7. **Texto junto a la señal:** lo que se escribe al costado, por ejemplo "4 Veletas" en una línea y "Alcantarilla" en la siguiente.
8. **Qué hay que hacer:** la letra que va junto a la señal (N, T, R, P, CH).
9. **Observaciones:** lo que va en la columna OBS., por ejemplo "Ajustar a demarcación".
10. **Foto** (opcional): saca una o varias con la cámara.
11. Toca **Guardar señal**.

Después de guardar, el Km, el lado y la señal quedan cargados para la siguiente; solo cambias lo que haga falta. Con **GPS al guardar** activado, cada señal guarda también su ubicación.

## 4. Casos especiales

| Caso | Cómo se carga |
| --- | --- |
| Fila de PK (mojón) | Señal **PK** (en Especiales). En "Valor" va el número de PK y la letra al lado. El Km puede quedar vacío: la fila se ubica sola. |
| Veletas de alcantarilla | Señal **VEL** (Veletas de alcantarilla). Elige **2 a +**, **2 a −** o **4 (a + y a −)**: el texto al costado se completa solo. Con lado **Ambos** sale en las dos columnas, en espejo. Van sin medidas. |
| Pantalla en blanco (amarilla o reglamentaria) | Señal **E-PA** (preventiva) o **R-00** (reglamentaria). Escribe el texto en "Texto en la señal" (una o varias líneas) y, si quieres, toca **Elegir** en "Pictograma encima" para agregar un pictograma: va a la izquierda y el texto a la derecha. |
| Altura máxima | Señal **P-AM**. En "Altura" escribe la altura de ese lugar, por ejemplo 4.20 m: sale entre los dos triangulitos. |
| Velocidad o peso máximo | Señales **R-19** y **R-17**: escribe el número de ese lugar. |
| Señal sobre el camino lateral (ej. PARE) | Lado **lat. Izq** o **lat. Der**. Va a la columna lat. |
| Varias señales en el mismo Km | Guárdalas una por una con el mismo Km. Quedan juntas en la misma fila. |
| Señal de destino, rotonda o servicio (cartel verde o azul) | Pestaña **Informativas** del catálogo: se diseña en el editor (ver 4b). |
| Señal que no está en el catálogo | En el catálogo, **+ Señal personalizada**: le pones código, nombre y forma. Queda guardada para la próxima vez. |
| Una letra nueva (ej. otra acción) | **Editar letras** o el botón **+ nueva** al final de las letras: escribes la letra y su significado, y queda elegida para esa señal. Queda guardada para las próximas. |

## 4b. Señales informativas (editor)

Las informativas se diseñan en el momento, con todo editable.

1. En el catálogo, pestaña **Informativas**: elige **Nueva** (en blanco) o una de las plantillas (las tuyas primero, después los ejemplos del catálogo DNV). Se abre el editor.
2. Arriba a la izquierda eliges **Color** (verde, azul o blanco), **Forma** (rectángulo, flecha a la derecha o a la izquierda, con recuadro para rutero) y **Medida** (2.40 x 2.40, 2.40 x 1.20, 1.80 x 0.90, 1.80 x 0.45, 0.90 x 0.30, 0.60 x 0.90 u otra a mano). El texto y las flechas cambian solos a blanco o negro según el fondo.
3. Agregas lo que lleve: **+ Texto** (varios renglones con Enter, letra DNV y alto de letra), **+ Rutero** (le escribes el número), **+ Flecha**, **+ Pictograma** (pictogramas y partes de las señales de ejemplo), **+ Rotonda**, y **✎ Trazo de movimiento**: dibujas con el dedo o el lápiz el recorrido y queda la flecha prolija.
4. Tocas un elemento para elegirlo: lo arrastras para moverlo, el **círculo** lo gira y el **cuadrado** lo agranda o achica. Abajo tienes más opciones: girar 90°, espejar, tamaño, centrar, duplicar, al frente/atrás y borrar. **Deshacer** vuelve atrás.
5. **Listo** la deja en la señal. La medida va sola a OBS. Con **Guardar como plantilla** la reusas después en este u otro proyecto.

En el CAD la informativa sale por partes para poder retocarla: el fondo, cada pictograma, flecha y rutero como bloque (capas INF_FONDO e INF_ELEMENTOS) y los textos y números de ruta como texto con la letra DNV (capa INF_TEXTO).

## 5. Corregir o borrar

1. En la planilla, toca la señal que quieres cambiar. Se marca en amarillo y sus datos vuelven al formulario.
2. Cambia lo que haga falta y toca **Guardar cambios**.
3. Para eliminarla, toca **Borrar** y confirma. No se puede deshacer.

Si tocaste una señal por error y no quieres cambiarla, toca **Cancelar edición**.

## 6. Exportar

Toca **Exportar** (botón amarillo, arriba) y elige el formato. En el iPad se abre el menú de compartir: desde ahí lo guardas en Archivos o lo mandas por mail o WhatsApp.

| Formato | Para qué sirve |
| --- | --- |
| PDF | Las láminas A4 con la planilla y el rótulo, listas para imprimir. Si hay fotos, van en un anexo al final (se puede desactivar). |
| CAD (DXF) | Las mismas láminas en milímetros, una al lado de la otra. Se abre en AutoCAD. |
| Excel (CSV) | La lista de señales en tabla, para contar cantidades o hacer cómputos. |
| Respaldo (.json) | Todo el proyecto con fotos. Sirve para pasarlo a otra tablet (Proyecto → Importar respaldo) o guardar una copia. |

Cada señal se ajusta a su casillero según su forma (rombo, círculo, pantalla ancha, placa alta) y queda centrada; si hay varias en el mismo casillero se reparten parejo.

En el DXF cada señal es un **bloque** con el nombre de su código (R-7, P-1a, VEL…), dibujado igual que en el catálogo CAD de la DNV, girado y espejado como en la planilla. Los números y textos de las señales van como texto aparte (capa VALOR); las letras, la grilla y el rótulo van en capas separadas. Toda la planilla del CAD está en letra Arial.

## 7. Consejos y problemas frecuentes

- **Haz un respaldo al terminar cada día de campo** (Exportar → Respaldo) y guárdalo en Drive o mándatelo por mail. Los datos viven solo en la tablet: si se borra la app o los datos de Safari, se pierden.
- **No borres la app del iPad** ni los datos de sitios web en Ajustes → Safari mientras haya relevamientos sin exportar.
- **"Falta la librería de PDF":** la app todavía no se abrió con internet. Conéctate, ábrela una vez y vuelve a exportar.
- **"No entiendo ese Km":** usa el formato 13.250 o 13+1040, sin letras.
- **El GPS dice "Sin GPS":** la señal se guardó igual. Revisa que el iPad tenga la ubicación activada para Safari.
- **No reconoce la silueta:** dibújala más grande y cerrada, o busca la señal por código.
- **Catálogo:** las preventivas y reglamentarias son los dibujos del catálogo CAD de la DNV. Las informativas se arman en el editor con los elementos del catálogo de informativas. Si una señal se ve mal o falta, avísale a Claude en el chat del proyecto.
