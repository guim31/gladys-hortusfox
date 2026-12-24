# HortusFox

Lleve sus plantas y tareas de jardín de [HortusFox](https://www.hortusfox.com)
a Gladys: qué plantas tienen sed, qué tareas están pendientes, en cada
ubicación de la casa y el jardín. Un toque en el panel registra un riego, una
escena marca el jardín como regado cuando se cierra la electroválvula, y otra
le recuerda las tareas del día.

> **Sus comentarios son bienvenidos.** Esta integración se probó con un
> HortusFox real (imagen Docker `ghcr.io/danielbrendel/hortusfox-web`,
> versión 6.4, diciembre de 2026), aún no en el uso diario. Si algo no
> funciona como se describe, dígalo en el
> [foro de Gladys](https://community.gladysassistant.com) o en las
> [issues](https://github.com/guim31/gladys-hortusfox/issues).

## Lo que necesita

- Gladys Assistant 5.1.0 o posterior.
- Un **HortusFox autoalojado**, accesible desde Gladys.
- Una **clave de API** del espacio de trabajo. En HortusFox, como
  administrador: **Admin** → pestaña **API** → añada una clave y cópiela (32
  caracteres). Si HortusFox lo pide, active también la API allí.

## Instalación

1. En Gladys, **Integraciones** → instale **HortusFox**.
2. En la pantalla **Configuración**, rellene:
   - **Dirección**: la dirección de HortusFox, por ejemplo
     `http://192.168.1.20:8080`, o `https://plantas.example.org` detrás de un
     proxy inverso (un prefijo de ruta como `/hortusfox` se conserva);
   - **Clave de API**: la clave creada en HortusFox.
3. Opciones:
   - **Regar después de**: una planta está _por regar_ cuando su último riego
     tiene al menos estos días, de 1 a 30 (7 por defecto). HortusFox no tiene
     frecuencia de riego por planta: el umbral es el mismo para todas;
   - **Aceptar certificados autofirmados**: para una dirección `https://` con
     certificado autofirmado, solo para su propio servidor;
   - **Intervalo de actualización**: de 1 a 30 minutos (5 por defecto). La
     medianoche se sigue siempre a tiempo, sea cual sea el intervalo;
   - **Idioma de los nombres de funciones**: los nombres de las funciones al
     añadir un dispositivo (francés por defecto).
4. Guarde y luego **Probar la conexión**: se lee HortusFox y se muestra el
   número de plantas, ubicaciones y tareas abiertas.
5. En la pestaña **Descubrimiento**, añada los dispositivos que desee.

## Dispositivos

**HortusFox** (el espacio de trabajo) tiene cuatro funciones:

| Función             | Lo que indica                                                            |
| ------------------- | ------------------------------------------------------------------------ |
| `Plantas por regar` | plantas de las ubicaciones activas cuyo último riego es bastante antiguo |
| `Tareas para hoy`   | tareas abiertas que vencen hoy                                           |
| `Tareas atrasadas`  | tareas abiertas cuyo vencimiento ha pasado                               |
| `Tareas abiertas`   | todas las tareas no hechas, con o sin vencimiento                        |

**HortusFox _ubicación_**, uno por ubicación activa de HortusFox (salón,
balcón, invernadero…), tiene tres:

| Función                    | Lo que indica                                                 |
| -------------------------- | ------------------------------------------------------------- |
| `Plantas por regar`        | plantas de la ubicación cuyo último riego es bastante antiguo |
| `Plantas`                  | plantas de la ubicación (las plantas archivadas no cuentan)   |
| `Riego más antiguo (días)` | días desde el riego de la planta más sedienta de la ubicación |

Una planta **sin fecha de riego** en HortusFox cuenta como planta, nunca como
_por regar_: riéguela una vez (o indique la fecha) para seguirla. Los días y
«hoy» son días naturales en la zona horaria de Gladys. La API de HortusFox no
vincula las tareas a una ubicación: solo se cuentan en el espacio de trabajo.

## Panel

El widget **Plantas y tareas** muestra dos mosaicos (plantas por regar,
tareas pendientes), la lista de las plantas más sedientas con sus días sin
agua y su ubicación, luego las tareas atrasadas y las del día, y hasta cuatro
botones: un toque en una planta registra un riego ahora, un toque en una
tarea la marca como hecha. Elija un dispositivo de ubicación en la
configuración del widget para ver solo sus plantas; las tareas y los botones
también se pueden ocultar allí.

Los contadores también pueden ir al panel como cualquier función de
dispositivo.

## Escenas

### Disparadores

- **Planta de HortusFox por regar**: una planta ha alcanzado el intervalo de
  riego desde su último riego, una vez por riego (regada de nuevo, se anuncia
  otra vez cuando se seca). Filtros: la ubicación (un dispositivo de ubicación; el dispositivo del espacio de HortusFox no corresponde a ninguna planta), el nombre de la planta. Información transmitida a las acciones:
  la planta, su número, su ubicación, los días desde su riego, la fecha de
  ese riego.
- **Tarea de HortusFox pendiente**: una tarea abierta ha alcanzado su fecha de
  vencimiento, o se creó ya vencida, una vez por vencimiento. Filtro: el
  título de la tarea. Información: la tarea, su número, su descripción, su
  vencimiento, si está atrasada.

Lo que ya está por regar o pendiente en el primer arranque es conocido, no
nuevo: no se dispara nada por ello. Un reinicio no anuncia nada dos veces.

### Acciones

- **Marcar una planta de HortusFox como regada**: fija el último riego de una
  planta en este momento. Indique el **nombre** de la planta tal como está
  escrito en HortusFox (sin distinguir mayúsculas ni acentos) o su **número**
  (`#12`, el número en la dirección de la página de la planta). El campo
  acepta variables de escena. Resultados: la planta, su número, su ubicación.
- **Marcar una ubicación de HortusFox como regada**: fija el último riego de
  todas las plantas de un dispositivo de ubicación en este momento.
  Resultados: la ubicación, el número de plantas regadas.
- **Marcar una tarea de HortusFox como hecha**: marca una tarea abierta, como
  su casilla en HortusFox. Como allí, HortusFox ya no vuelve a programar una tarea recurrente marcada (su recurrencia se conserva: desmárquela en HortusFox para reactivarla).
  Indique el **título** de la tarea o su **número**. Resultados: la tarea, su
  número.

### Ideas de escenas

- Cuando se cierra la electroválvula del jardín, ejecutar **Marcar una
  ubicación de HortusFox como regada** en el jardín.
- **Planta de HortusFox por regar**: enviar un mensaje con la planta y su
  ubicación.
- A las 8, si `Tareas para hoy` es mayor que 0, anunciarlo en el altavoz.
- Una etiqueta NFC en la regadera ejecuta **Marcar una planta de HortusFox
  como regada** con `Monstera`.

## Solución de problemas

- **«HortusFox no responde»**: compruebe la dirección y el puerto desde el
  equipo de Gladys (la dirección abre HortusFox en un navegador).
- **«Clave de API rechazada»**: la clave se eliminó, desactivó o escribió
  mal. Compruébela en HortusFox (Admin, API).
- **«No hay ninguna API de HortusFox en esta dirección»**: la dirección
  responde, pero no con la API de HortusFox: compruebe el puerto.
- **«La dirección redirige»**: introduzca la dirección `https://`, o corrija
  el prefijo de ruta detrás de un proxy inverso (HortusFox envía las rutas
  desconocidas a su página de inicio de sesión).
- **Falta una planta**: HortusFox excluye las plantas de una ubicación
  inactiva y las plantas archivadas (historial).
- Registros: `LOG_LEVEL=debug` en el contenedor muestra cada lectura.

## Límites

- HortusFox se lee cada 1 a 30 minutos (y a medianoche): un cambio hecho en
  HortusFox aparece en Gladys en ese plazo.
- La integración lee plantas, ubicaciones y tareas, registra riegos y marca
  tareas: no crea ni elimina nada.
- El umbral de riego es el mismo para todas las plantas: HortusFox no tiene
  frecuencia de riego por planta.
- HortusFox guarda fechas sin zona horaria: la integración las lee en la zona
  horaria de Gladys, que debe ser la de HortusFox (`APP_TIMEZONE`).
- Cada lectura hace dos solicitudes; regar una ubicación hace una por planta.
- Gladys no guarda datos de HortusFox fuera de `/data/hortusfox-state.json`
  (las plantas y tareas ya anunciadas a las escenas).
- Sin relación con HortusFox.
