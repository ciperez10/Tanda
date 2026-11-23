# Tanda

Diario de entrenamiento y hábitos para el iPhone. La sesión en curso se guarda al introducir pesos y repeticiones. Las fotos y los registros se almacenan en el dispositivo mediante IndexedDB.

## Instalar en el iPhone

1. Abre el enlace de Tanda en Safari con conexión. Accede con tu cuenta si el enlace privado te lo pide.
2. En el menú **Compartir**, elige **Agregar a inicio**. Si aparece **Abrir como app web**, actívalo y toca **Agregar**.
3. Abre Tanda desde el nuevo icono y espera a ver **Lista sin conexión** en la cabecera. Desde ese momento puedes usarla en modo avión, incluidas las fotos de los 12 ejercicios.

## Registrar una sesión

Toca **Iniciar entrenamiento**. Puedes cambiar de ejercicio desde la tira de imágenes, tocar el número de serie para elegir su tipo y cambiar entre kg y lbs. El peso introducido corresponde a la carga que quieres contabilizar por repetición. Un peso de cero permite registrar ejercicios con el peso corporal.

Marca las series que completes. **Más** permite reemplazar, reordenar o agrupar ejercicios. Los miembros de una superserie aparecen juntos en verde. Al completar una serie, Tanda pasa al compañero pendiente de la ronda. Después de la ronda empieza el descanso.

**Terminar** detiene el contador y abre el resumen. Puedes añadir una foto y ajustar el peso corporal antes de **Guardar entrenamiento**. El volumen suma peso × repeticiones de las series marcadas. Las calorías activas se calculan con los datos registrados para los ejercicios. En el historial puedes abrir y eliminar una sesión y su foto.

## Alimentación y perfil

En Comida puedes elegir una fecha, registrar alimentos por raciones, guardar combinaciones y anotar agua. Los datos nutricionales proceden de tus etiquetas. El escáner identifica los códigos de tu biblioteca local. Completa tu perfil para ver estimaciones personales y tu objetivo. Los datos faltantes se indican en pantalla.

## Control de hábitos

Elige un día del calendario. El botón **+** registra el hábito y la marca permite anularlo. Toca el nombre para abrir el detalle, consultar la racha o editar el hábito. Los hábitos malos cuentan los días en que evitas la conducta. El control sirve para registrar o anular una incidencia.

El gimnasio cuenta una vez por fecha. Su meta inicial es de tres días por semana. Su racha admite hasta dos días de descanso entre entrenamientos. Los hábitos personales cuentan días programados consecutivos. Puedes elegir días de la semana o del mes, una cantidad de días por semana o por mes o un intervalo de varios días.

La confirmación visual respeta el ajuste de movimiento reducido. En iPhone con iOS 18 o posterior los controles de marcado emplean el interruptor háptico de Safari. El toque depende del dispositivo y sus ajustes. [WebKit](https://webkit.org/blog/15865/webkit-features-in-safari-18-0/#switch)

Usa el icono instalado para conservar tu diario en el mismo almacenamiento. Eliminar la app o borrar sus datos locales puede borrar sus registros.

## Ejecutar esta copia

La carpeta `dist` contiene la aplicación completa y se puede servir desde un alojamiento HTTPS. En un ordenador con Python puedes probarla con `python -m http.server 8000 --bind 127.0.0.1 --directory dist` y abrir `http://localhost:8000`. Para probar las reglas de registro y las rachas, ejecuta `node --test pruebas.mjs`. Tras editar archivos de `dist`, ejecuta `node preparar-offline.mjs` para actualizar la caché antes de publicar.

## Recursos

- La portada es una imagen original generada para Tanda. Las fotografías de diez ejercicios proceden de [Free Exercise DB](https://github.com/yuhonas/free-exercise-db).
- El peso muerto rumano incluye fotogramas de una demostración de Capt. Matthew Holfinger, USMC. [DVIDS](https://www.dvidshub.net/video/548459/dumbbell-romanian-deadlift)
- La sentadilla goblet muestra dos posiciones ilustradas. [Exercise data by RepDB (repdb.co)](https://repdb.co/)
- La tipografía Barlow Condensed se distribuye con [su licencia OFL](dist/assets/barlow-license.txt).
