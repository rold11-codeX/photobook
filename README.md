# Álbumes de viaje

Editor local de fotolibros. Se abre en el navegador. No usa npm ni una base de datos: las fotos de los viajes ya están en `editor/`, y lo que edites se guarda en ese navegador.

## Levantar

Desde la carpeta del proyecto:

```bash
python3 -m http.server 8080 --directory editor
```

Abrí http://127.0.0.1:8080/

Dejá esa terminal abierta mientras uses el editor. Si el puerto 8080 está ocupado, cambialo (por ejemplo `8081`) y usá la misma cifra en la dirección.

## Bajar

En la terminal donde está corriendo el servidor, presioná `Ctrl+C`.

Si esa terminal ya no está a mano:

```bash
lsof -ti :8080 | xargs kill
```
