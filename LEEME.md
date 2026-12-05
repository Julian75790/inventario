# Gestor de inventario de cannabis (XAMPP + MySQL)

## Instalación
1. Abre el Panel de XAMPP y enciende **Apache** y **MySQL**.
2. Copia esta carpeta a `C:\xampp\htdocs\gestor-inventario` (Mac/Linux: `/opt/lampp/htdocs/`).
3. Abre http://localhost/phpmyadmin → pestaña **Importar** → elige `database.sql` → **Importar**.
4. Abre http://localhost/gestor-inventario/

Si tu MySQL tiene contraseña, cámbiala al inicio de `api.php` (`DB_PASS`).

> Esta versión agrega usuarios y cambia la base de datos: vuelve a importar `database.sql`. Recrea las tablas de `gestor_inventario` y borra lo que tuvieras ahí.

## Primer ingreso
Usuario **admin**, contraseña **admin123** (se crea solo la primera vez que alguien inicia sesión).
Cámbiala enseguida: haz clic en tu nombre arriba a la derecha → *Cambiar mi contraseña*.

## Usuarios y permisos
| | Empleado | Administrador |
|---|:-:|:-:|
| Ver inventario y movimientos | ✔ | ✔ |
| Registrar entradas y salidas | ✔ | ✔ |
| Agregar y editar productos | ✔ | ✔ |
| Eliminar productos | | ✔ |
| Crear, editar y desactivar usuarios | | ✔ |

Cada entrada, salida o ajuste guarda quién lo hizo y cuándo. Se ve en **Movimientos**, con filtro por tipo.
Un usuario desactivado ya no puede entrar, pero su historial se conserva.
Eliminar un producto lo quita del inventario y conserva su historial.

## Estructura
- `index.html`: la página (solo estructura).
- `css/styles.css`: diseño en rosado y rojo, modo claro y oscuro automático.
- `js/app.js`: la lógica de la interfaz.
- `api.php`: la API (sesión, permisos y MySQL).
- `database.sql`: tablas, vistas de recomendaciones y datos de ejemplo.

Para uso local o en una red de confianza. Si lo publicas en internet, usa HTTPS.
