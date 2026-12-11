<div align="center">

<img src="public/images/cybertec-isotipo.png" alt="Cybertec" width="84">

# CYBER-ENVIRONMENT

**Todo Cybertec, en un solo entorno.**

Portal interno de Cybertec: un planeta 3D interactivo donde cada aplicación de la empresa es un nodo.

<br>

![Laravel](https://img.shields.io/badge/Laravel-13-FF2D20?style=for-the-badge&logo=laravel&logoColor=white)
![PHP](https://img.shields.io/badge/PHP-8.3-777BB4?style=for-the-badge&logo=php&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-WebGL-000000?style=for-the-badge&logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Plesk](https://img.shields.io/badge/Deploy-Plesk-52BBE6?style=for-the-badge&logo=plesk&logoColor=white)

<br>

<img src="docs/screenshots/01-portal.webp" alt="Portal Cyber-Environment" width="100%">

<sub><b>Planeta</b> · <a href="#-cada-app-su-color">Colores</a> · <a href="#-acceso-protegido">Acceso</a> · <a href="#-modo-administrador">Admin</a> · <a href="#-protector-de-pantalla">Protector</a> · <a href="#-en-el-celular">Celular</a> · <a href="#-cómo-está-hecho">Stack</a> · <a href="#-desarrollo">Desarrollo</a></sub>

</div>

<br>

## ◆ El planeta

Un globo de **puntos tipo matriz LED** renderizado con shaders propios en WebGL: continentes con curvas de nivel, anillos orbitales, un halo y una línea de escaneo que lo recorre. Se arrastra, gira solo y cada aplicación es un **nodo** con su mira y su etiqueta.

<table>
<tr>
<td width="33%" align="center">🪐<br><b>3D interactivo</b><br><sub>Arrastra, gira con inercia y enfoca cada nodo</sub></td>
<td width="33%" align="center">⌨️<br><b>Navegación con teclado</b><br><sub>Flechas para recorrer los nodos, Esc para salir</sub></td>
<td width="33%" align="center">💻<br><b>Código vivo</b><br><sub>Líneas de código que corren de fondo y se escriben en vivo</sub></td>
</tr>
</table>

<br>

## ◆ Cada app, su color

El portal es **negro, gris y blanco**. Al seleccionar una aplicación, todo el entorno (planeta, código, panel y lente) se tiñe de su color.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/02-app-axis.webp" alt="Axis"></td>
<td width="50%"><img src="docs/screenshots/03-app-nexo.webp" alt="Nexo"></td>
</tr>
<tr>
<td align="center"><sub><b>Axis</b> · calendario y organización</sub></td>
<td align="center"><sub><b>Nexo</b> · cotizaciones</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/04-app-helpdesk.webp" alt="Helpdesk"></td>
<td width="50%"><img src="docs/screenshots/05-app-nextcloud.webp" alt="Nextcloud"></td>
</tr>
<tr>
<td align="center"><sub><b>Helpdesk</b> · tickets de soporte</sub></td>
<td align="center"><sub><b>Nextcloud</b> · archivos y colaboración</sub></td>
</tr>
</table>

<br>

## ◆ Acceso protegido

Sin sesión, el portal se puede recorrer pero **ninguna aplicación se puede abrir**: el servidor ni siquiera envía sus direcciones. El acceso es **oculto**, sin botones a la vista, y llega con una lluvia de código que cubre la pantalla.

<img src="docs/screenshots/07-transicion.webp" alt="Transición de código" width="100%">

<table>
<tr>
<td width="50%"><img src="docs/screenshots/08-login-user.webp" alt="Login USER"></td>
<td width="50%"><img src="docs/screenshots/09-login-admin.webp" alt="Login ADMIN"></td>
</tr>
<tr>
<td align="center"><sub><b>USER</b> · abre las aplicaciones</sub></td>
<td align="center"><sub><b>ADMIN</b> · además gestiona los sitios</sub></td>
</tr>
</table>

<br>

## ◆ Modo administrador

El administrador agrega sitios nuevos al planeta **sin tocar código**: nombre, URL, colores y ubicación. La ubicación puede ser aleatoria (en un punto libre, lejos de los demás nodos), elegida con un clic sobre el planeta o escrita en coordenadas. También puede eliminar los sitios que agregó.

<img src="docs/screenshots/10-admin-agregar-sitio.webp" alt="Agregar sitio" width="100%">

<br>

## ◆ Protector de pantalla

Tras unos minutos sin actividad, el portal se despeja: queda solo el planeta girando, el logo encima y el código del fondo. Cualquier movimiento lo devuelve.

<img src="docs/screenshots/11-protector-de-pantalla.webp" alt="Protector de pantalla" width="100%">

<br>

## ◆ En el celular

<div align="center">
<table>
<tr>
<td align="center"><img src="docs/screenshots/12-celular-portal.webp" alt="Celular: portal" width="230"></td>
<td align="center"><img src="docs/screenshots/13-celular-axis.webp" alt="Celular: Axis" width="230"></td>
<td align="center"><img src="docs/screenshots/14-celular-login.webp" alt="Celular: login" width="230"></td>
</tr>
</table>
</div>

<br>

## ◆ Cómo está hecho

```mermaid
flowchart LR
    U([Navegador]) -->|GET /| L[Laravel 13]
    L -->|apps según la sesión| V[Vista Blade]
    V --> P[Planeta · Three.js]
    V --> C[Código · Canvas 2D]
    V --> A[Sesiones y admin]
    L --- CFG[(config/portal.php<br>apps base)]
    L --- JSON[(storage · apps.json<br>sitios agregados)]
```

| Capa | Qué usa |
|---|---|
| **Backend** | Laravel 13 · PHP 8.3 · sesiones en archivos, sin base de datos |
| **3D** | Three.js con shaders GLSL propios (puntos, halo, escaneo) |
| **Efectos** | Canvas 2D: código de fondo y lluvia de transición con atlas de glifos |
| **Estilos** | CSS puro con `@property` para animar los colores del tema |
| **Tipografía** | Orbitron · Space Grotesk · JetBrains Mono (servidas desde el propio sitio) |
| **Build** | Vite 8 · `public/build` versionado: el servidor no necesita Node |

**Fluidez**, siempre por encima de 60 fps en equipos normales:

- Lo que queda tapado deja de dibujarse: el planeta se congela bajo la lluvia de código.
- La calidad se ajusta sola si el equipo no alcanza ~45 fps.
- Sin desenfoques sobre el contenido animado.
- El DOM solo se toca cuando un valor cambia de verdad.

<br>

## ◆ Desarrollo

<details>
<summary><b>Correr en local</b></summary>

```bash
composer install
cp .env.example .env
php artisan key:generate
npm install
npm run dev          # en otra terminal: php artisan serve
```

Si cambias algo en `resources/js` o `resources/css`, compila antes de hacer commit:

```bash
npm run build
```

La carpeta `public/build` **se sube al repositorio** a propósito: así el servidor no necesita Node.js.

</details>

<details>
<summary><b>Editar las aplicaciones base</b></summary>

Las aplicaciones base están en [`config/portal.php`](config/portal.php):

| Campo | Para qué sirve |
|---|---|
| `name`, `category`, `description`, `url` | Datos de la aplicación |
| `code` | Etiqueta corta que aparece sobre el planeta |
| `color`, `color_alt` | Colores que toma el portal al seleccionarla |
| `lat`, `lon` | Ubicación del nodo en el planeta (grados) |

Cambiar `config/portal.php` **no** requiere recompilar, porque es PHP. Los sitios que agrega el administrador se guardan aparte, en `storage/app/private/portal/apps.json`. Ese archivo no está en git y sobrevive a los despliegues.

El protector de pantalla se configura con `PORTAL_SCREENSAVER_MINUTES` en el `.env`: por defecto son 3 minutos, y `0` lo desactiva.

</details>

<details>
<summary><b>Despliegue en Plesk (Laravel Toolkit)</b></summary>

1. En el dominio, abre **Laravel Toolkit** y crea la app desde el repositorio Git (rama `main`).
2. Verifica que el *document root* apunte a `/public` y que PHP sea **8.3 o superior**.
3. En el `.env` de producción pon `APP_ENV=production` y `APP_DEBUG=false`, y genera la clave con `php artisan key:generate`.
4. Pasos de despliegue: `composer install --no-dev --optimize-autoloader` y `php artisan optimize`.
   No hace falta `npm` ni base de datos.

</details>

<details>
<summary><b>Nota sobre Composer</b></summary>

`composer.json` ignora **dos** avisos de seguridad de Packagist (`PKSA-4hy6-m98j-dz9f` y `PKSA-8qx3-n5y5-vvnd`). Su rango de versiones está mal escrito y bloquea *todas* las versiones de Laravel, incluso las ya corregidas. Los dos fallos se resolvieron en versiones muy anteriores a la `^13.46` que exige el proyecto. Si Packagist corrige esos rangos, se pueden quitar de `config.policy.advisories.ignore-id`.

</details>

<br>

<div align="center">
<img src="public/images/cybertec-isotipo.png" alt="" width="36">
<br>
<sub><b>CYBERTEC</b> · Portal interno</sub>
</div>
