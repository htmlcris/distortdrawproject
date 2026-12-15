---
name: DISTORTDRAW STUDIO
description: Ropa gráfica de autor con una experiencia de compra directa y editorial.
colors:
  background: "#0a0a0a"
  foreground: "#ffffff"
  primary: "#e50914"
  primary-hover: "#b80710"
  primary-text: "#ff5c63"
  surface: "#111111"
  surface-raised: "#151515"
  surface-inset: "#080808"
  border: "#292929"
  muted: "#aaa7a7"
  text-secondary: "#c8c5c5"
  focus: "#ff434a"
  modal-backdrop: rgb(0 0 0 / 76%)
  notice-text: "#f2d8a7"
  notice-bg: "#211a0c"
  notice-border: "#b48537"
  garment-white: "#f1f0ed"
  garment-beige: "#c9b89d"
  garment-beige-border: "#9e907c"
  light-warning: "#79430c"
  light-success: "#086344"
  light-error: "#a60710"
  light-background: "#f6f5f1"
  light-foreground: "#101010"
  light-inset: "#eae9e5"
  light-border: "#cccac5"
  light-secondary: "#363432"
  light-muted: "#595754"
  light-focus: "#be0712"
  swatch-black: "#121212"
  swatch-white: "#f5f5f5"
  swatch-beige: "#d2b48c"
typography:
  poster:
    fontFamily: Anton, Barlow Condensed, sans-serif
    fontSize: clamp(48px, 7vw, 96px)
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.015em"
  purchase-title:
    fontFamily: Anton, Barlow Condensed, sans-serif
    fontSize: clamp(32px, 4vw, 54px)
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.015em"
  mobile-brand:
    fontFamily: Anton, Barlow Condensed, sans-serif
    fontSize: clamp(18px, 5.8vw, 26px)
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "-0.015em"
  display:
    fontFamily: Anton, Barlow Condensed, sans-serif
    fontSize: min(8.05vw, 6rem)
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.015em"
  display-mobile:
    fontFamily: Anton, Barlow Condensed, sans-serif
    fontSize: min(15.8vw, 86px)
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.015em"
  headline:
    fontFamily: Anton, Barlow Condensed, sans-serif
    fontSize: clamp(32px, 4vw, 52px)
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.015em"
  headline-mobile:
    fontFamily: Anton, Barlow Condensed, sans-serif
    fontSize: clamp(32px, 9vw, 44px)
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.015em"
  product-title:
    fontFamily: Anton, Barlow Condensed, sans-serif
    fontSize: clamp(30px, 4vw, 46px)
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.015em"
  body:
    fontFamily: system-ui, sans-serif
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.7
    letterSpacing: 0em
  body-small:
    fontFamily: system-ui, sans-serif
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: 0em
  body-medium:
    fontFamily: system-ui, sans-serif
    fontSize: 0.9375rem
    fontWeight: 400
    lineHeight: 1.7
    letterSpacing: 0em
  subtitle:
    fontFamily: system-ui, sans-serif
    fontSize: 1.0625rem
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: 0em
  card-title:
    fontFamily: Barlow Condensed, system-ui, sans-serif
    fontSize: clamp(21px, 1.6vw, 26px)
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: 0em
  label:
    fontFamily: Barlow Condensed, system-ui, sans-serif
    fontSize: 0.8125rem
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: 0.08em
  mono:
    fontFamily: ui-monospace, SFMono-Regular, Menlo, monospace
    fontSize: 0.75rem
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0em
  micro:
    fontSize: 0.625rem
    fontWeight: 600
    lineHeight: 1.4
  caption:
    fontSize: 0.6875rem
    fontWeight: 400
    lineHeight: 1.5
  meta:
    fontSize: 0.75rem
    fontWeight: 400
    lineHeight: 1.5
  account-title:
    fontFamily: Anton, Barlow Condensed, sans-serif
    fontSize: clamp(36px, 9vw, 50px)
    fontWeight: 400
    lineHeight: 1.12
    letterSpacing: "-0.015em"
  action:
    fontFamily: Barlow Condensed, system-ui, sans-serif
    fontSize: 18px
    fontWeight: 600
    letterSpacing: 0.035em
rounded:
  control: 2px
  panel: 0px
  scrollbar: 4px
spacing:
  "2": 0.5rem
  "3": 0.75rem
  "4": 1rem
  "6": 1.5rem
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.foreground}"
    typography: "{typography.action}"
    rounded: "{rounded.panel}"
    padding: 0 26px
    height: 54px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  product-card:
    textColor: "{colors.foreground}"
    typography: "{typography.card-title}"
    rounded: "{rounded.panel}"
  search-input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    height: 50px
    padding: 0 14px 0 44px
  navigation:
    backgroundColor: "{colors.background}"
    height: 78px
  account-input:
    backgroundColor: "{colors.surface-inset}"
    rounded: "{rounded.control}"
    height: 48px
  account-title:
    typography: "{typography.account-title}"
    textColor: "{colors.foreground}"
---

# Design System: DISTORTDRAW STUDIO

## Overview
**Creative North Star: “El archivo gráfico nocturno”**

La tienda presenta prendas como piezas de una colección gráfica de autor. El negro y los planos de tinta dan contexto a las ilustraciones originales; el rojo señala decisiones, disponibilidad e interacción. La composición editorial da prioridad a la obra y deja que la información comercial acompañe la compra con claridad.

La identidad se mantiene directa, de alto contraste y sin adornos que compitan con el arte. Las ilustraciones y el logotipo originales conservan su forma y tratamiento. La interfaz evita ornamentos de plantilla, efectos de distorsión añadidos a las obras y señales de navegación que no correspondan a un control real.

**Key Characteristics:**
- Negro tinta, blanco y rojo como sistema cromático de marca.
- Titulares condensados; texto de lectura en sistema sans serif.
- Planos casi negros y bordes discretos para enmarcar las prendas.

## Colors
La paleta usa el rojo como acento de acción y reserva los grises para jerarquía sobre superficies oscuras.

### Primary
- **Rojo de acción** (#e50914): botones principales, selección y acentos de navegación.
- **Rojo de interacción** (#b80710): estado hover de la acción principal.
- **Rojo de lectura** (#ff5c63): texto e iconos rojos pequeños sobre fondos oscuros para mantener contraste AA.

### Neutral
- **Negro tinta** (#0a0a0a): fondo de página y navegación.
- **Blanco** (#ffffff): texto primario y contraste sobre rojo.
- **Panel** (#111111): tarjetas y zonas de contenido elevadas tonalmente.
- **Panel alto** (#151515): estados o superficies secundarias.
- **Negro inset** (#080808): fondo detrás de las prendas.
- **Borde humo** (#292929): separación entre paneles oscuros.
- **Texto secundario** (#aaa7a7): metadatos y lectura auxiliar.
- **Texto de navegación** (#c8c5c5): controles y etiquetas con más énfasis.
- **Foco** (#ff434a): contorno visible de teclado.
- **Fondo modal** (rgb(0 0 0 / 76%)): oscurece el contenido tras un diálogo.
- **Aviso** (#f2d8a7 sobre #211a0c, borde #b48537): avisos de catálogo.
- **Tonos de prenda** (#f1f0ed y #c9b89d, con borde #9e907c): variables de referencia para blanco y beige. El selector de compra utiliza los valores swatch-black, swatch-white y swatch-beige de ColorSelector.tsx.

En el tema claro, los paneles blancos se distinguen del fondo marfil por un borde fino. El texto pequeño de acción usa el rojo de interacción. Los avisos de éxito, error y advertencia tienen tonos propios para fondos claros.

## Typography
Anton da voz a los títulos en mayúsculas. Barlow Condensed distingue los botones, la navegación y los nombres del catálogo. El texto de lectura usa system-ui. Los códigos y referencias breves usan ui-monospace.

### Hierarchy
- **Portada.** El título crece con la ventana hasta 96 px en escritorio y 86 px en móvil. El bloque de pasos utiliza la escala headline.
- **Catálogo.** El título usa poster. El nombre de cada prenda se centra con Barlow Condensed entre 21 y 26 px, con peso 600.
- **Producto.** La página de detalle y la compra rápida tienen escalas distintas para dejar espacio a las opciones de compra.
- **Cuenta.** Un título de Anton entre 36 y 50 px permite dos líneas en la recuperación de contraseña. Los campos usan texto de 16 px y etiquetas de 14 px.
- **Lectura.** El cuerpo parte de 16 px. Los textos de apoyo usan 14 o 15 px. Las etiquetas pequeñas se reservan para información secundaria.

## Layout
La cabecera fija al desplazarse, el catálogo y el pie comparten un ancho máximo de 1440 px. El margen lateral usa clamp(20px, 5.55vw, 88px) y pasa a 20 px hasta 760 px. La portada coloca el logotipo a la derecha y lo apila bajo el texto en móvil.

La cuadrícula del catálogo añade columnas de al menos 275 px según el espacio disponible. Si el contenedor es más estrecho, la tarjeta ocupa todo el ancho. Deja 18 px entre columnas y 36 px entre filas. Los filtros pasan a dos columnas hasta 1080 px. Hasta 760 px, categorías y búsqueda ocupan una fila cada una. Hasta 380 px, cada selector también ocupa su propia fila.

## Elevation & Depth
El catálogo usa superficies planas. El carrito separa el panel del contenido con un fondo oscuro y una sombra lateral. En las pantallas de cuenta, el panel deja entrever el patrón mediante un fondo al 94 %, desenfoque de 12 px y sombra de 0 20px 70px rgb(0 0 0 / 16%). El patrón de pliegues y estrellas enmarca el formulario sin interceptar pulsaciones.

## Shapes
Los paneles editoriales tienen esquinas rectas y los campos de cuenta tienen un radio de 2 px. Los bordes de 1 px separan superficies. Las muestras de color son circulares y llevan el nombre del tono al lado.

## Components
- **Acción principal.** Fondo rojo, texto blanco y altura mínima de 54 px. El espacio lateral pasa de 26 a 15 px en móvil. Al pasar el puntero, el rojo se oscurece. Al pulsar, el control se comprime ligeramente si el movimiento está permitido.
- **Búsqueda.** El campo mide 50 px de alto y reserva 44 px a la izquierda para la lupa. La búsqueda convive con los filtros de categoría, corte y color. El número de resultados se anuncia a lectores de pantalla.
- **Navegación.** La barra interior mide 78 px en escritorio y 66 px en móvil. Catálogo, El estudio y Rastreo son los enlaces principales. La sección activa lleva un subrayado rojo en escritorio. Escape cierra el menú móvil y devuelve el foco al botón.
- **Tarjeta de producto.** El marco 3:2 contiene la imagen completa y el título se centra debajo. La tarjeta abre el diálogo de compra con la prenda elegida. El enlace conserva la ruta de detalle para abrirla en otra pestaña.
- **Selección de color.** La muestra de 16 px acompaña al nombre dentro de un botón de al menos 44 px. El borde rojo y aria-pressed identifican el tono activo.
- **Carrito.** Panel lateral de hasta 448 px con controles de cantidad de 44 px. Mientras está abierto, el resto de la página queda inactivo. Escape cierra el panel y devuelve el foco.
- **Cuenta.** AccountFrame centra un formulario de hasta 448 px para acceso, registro y los dos pasos de recuperación. El foco de teclado se indica con un contorno visible. Los botones de envío se desactivan durante la solicitud y los mensajes de estado y error se anuncian en el formulario.
- **Pie.** Los derechos de autor y «Envíos a todo el Ecuador» comparten una fila y se apilan hasta 700 px.

## Do's and Don'ts
### Do:
- **Do** conservar `#0a0a0a`, `#ffffff` y `#e50914` como base de marca.
- **Do** mostrar las ilustraciones de autor sin reinterpretarlas ni aplicarles filtros.
- **Do** mantener contornos de foco visibles y objetivos táctiles de al menos 44px.
- **Do** usar `#ff5c63` para acentos rojos pequeños sobre superficies oscuras y `#e50914` para acciones y titulares grandes.

### Don't:
- **Don't** añadir gradientes, sombras luminosas o adornos que resten atención a las prendas.
- **Don't** redibujar ni distorsionar el logotipo o las ilustraciones originales.
- **Don't** usar el rojo como texto auxiliar pequeño sobre fondo oscuro si no alcanza contraste legible.

## Motion
La presentación dura 820 ms al abrir o recargar una página. Volver al inicio desde otra sección muestra una línea roja breve sin cubrir la pantalla. Cuando una navegación se demora, el indicador superior aparece tras 120 ms.

En punteros precisos, la tarjeta sube 2 px y la imagen aumenta un 3 %. La compra rápida se abre en 320 ms y el carrito entra en 240 ms. Con movimiento reducido se omiten la presentación, la expansión y los desplazamientos. El foco y los cambios de color siguen visibles.
