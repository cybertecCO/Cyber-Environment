# Cyber-Environment

Portal interno de **Cybertec**: un planeta 3D interactivo desde el que se accede a todas las aplicaciones web de la empresa. La base es monocromática (negro, gris y blanco) y el entorno toma el color de cada aplicación al seleccionarla.

Construido con **Laravel 13** (PHP 8.3+) y **Three.js**, compilado con Vite.

## Editar aplicaciones y notificaciones

Todo el contenido está en [`config/portal.php`](config/portal.php):

| Campo | Para qué sirve |
|---|---|
| `name`, `category`, `description`, `url` | Datos que se muestran en el portal |
| `code` | Etiqueta corta que aparece sobre el planeta |
| `color`, `color_alt` | Colores que toma el portal al seleccionar la app |
| `lat`, `lon` | Ubicación del nodo en el planeta (grados) |

Las notificaciones de la campana también se definen ahí (`notifications`). Las que vienen son **de ejemplo**.

> Cambiar `config/portal.php` **no** requiere recompilar: es PHP.

## Desarrollo local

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

## Despliegue en Plesk (Laravel Toolkit)

1. En el dominio, abre **Laravel Toolkit** y crea la app desde el repositorio Git
   `git@github.com:cybertecCO/Cyber-Environment.git` (rama `main`).
2. Si el repositorio es privado, copia la clave SSH pública que muestra Plesk y agrégala en GitHub
   (**Settings → Deploy keys**).
3. Verifica que el *document root* apunte a `/public` y que la versión de PHP sea **8.3 o superior**.
4. En el `.env` de producción (editable desde el Toolkit):
   ```
   APP_ENV=production
   APP_DEBUG=false
   APP_URL=https://tu-dominio
   ```
   y genera la clave con `php artisan key:generate`.
5. Pasos de despliegue: `composer install --no-dev --optimize-autoloader` y `php artisan optimize`.
   No hace falta `npm` ni base de datos (sesiones y caché usan archivos).

## Nota sobre Composer

`composer.json` ignora **dos** avisos de seguridad de Packagist (`PKSA-4hy6-m98j-dz9f`, `PKSA-8qx3-n5y5-vvnd`).
Su rango de versiones está mal escrito y bloquea *todas* las versiones de Laravel, incluso las ya corregidas.
Ambos fallos están resueltos en versiones muy anteriores a la `^13.46` que exige el proyecto. Si Packagist corrige
esos rangos, se pueden quitar de `config.policy.advisories.ignore-id`.
