# Cyber-Environment

Portal interno de **Cybertec**: un planeta 3D interactivo desde el que se accede a todas las aplicaciones web de la empresa. La base es monocromática (negro, gris y blanco) y el entorno toma el color de cada aplicación al seleccionarla.

Construido con **Laravel 13** (PHP 8.3+) y **Three.js**, compilado con Vite.

## Editar aplicaciones

Todo el contenido está en [`config/portal.php`](config/portal.php):

| Campo | Para qué sirve |
|---|---|
| `name`, `category`, `description`, `url` | Datos que se muestran en el portal |
| `code` | Etiqueta corta que aparece sobre el planeta |
| `color`, `color_alt` | Colores que toma el portal al seleccionar la app |
| `lat`, `lon` | Ubicación del nodo en el planeta (grados) |

> Cambiar `config/portal.php` **no** requiere recompilar: es PHP.

## Sesiones: USER y ADMIN

**Sin sesión nadie puede abrir ninguna aplicación.** El visitante solo ve nombres y descripciones y puede mover el planeta con las flechas. El servidor no le envía las URLs: no están en el HTML ni en el JS.

El login es uno solo, con dos modos:

- **USER** (por defecto): cuenta compartida de Cybertec. Permite abrir las aplicaciones.
- **ADMIN** (botón **¿ADMIN?** al pie del login; **¿USER?** para volver): además agrega y elimina sitios.

El login es **secreto**: no hay ningún botón ni aviso visible. Solo se abre con **Ctrl + ↑** o tocando **5 veces seguidas** el escudo de Cybertec (celular/tablet). Sin sesión, el panel de cada app no muestra el botón *Abrir*. Con sesión de USER, Ctrl + ↑ abre directamente el modo ADMIN.

> Esto protege el portal. Las aplicaciones en sí tienen sus propias direcciones públicas: quien ya conozca una URL puede escribirla en el navegador.

Con sesión de admin aparece la barra **ADMIN · Agregar sitio · Salir**. Desde ahí puedes:

- **Agregar sitios**, con ubicación *aleatoria* (en un punto libre, lejos de los demás), *eligiendo con clic en el planeta* o *escribiendo las coordenadas*.
- **Eliminar sitios agregados**: selecciona el nodo y pulsa "Eliminar nodo" dos veces. Las apps base de `config/portal.php` no se pueden borrar desde el portal.

Los sitios agregados se guardan en `storage/app/private/portal/apps.json`. Ese archivo no está en git, así que sobrevive a los despliegues.

### Credenciales

Se leen del `.env` y nunca van en el código. Las contraseñas se guardan como hash bcrypt, **entre comillas simples**:

```
PORTAL_USER_NAME=CyberEnvironment
PORTAL_USER_PASSWORD_HASH='$2y$12$...'
PORTAL_ADMIN_EMAIL=correo@cybertec.com.co
PORTAL_ADMIN_PASSWORD_HASH='$2y$12$...'
```

Para cambiar una contraseña ejecuta `php artisan portal:user-password` o `php artisan portal:admin-password`. Pega la línea que imprime en el `.env` y luego ejecuta `php artisan optimize`.

El login permite 5 intentos fallidos por minuto por IP, sumando USER y ADMIN.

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
