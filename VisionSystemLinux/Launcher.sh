#!/bin/bash

echo "==============================="
echo "Iniciando MARSIGHT..."
echo "==============================="

# Ir al directorio del usuario
cd /home/USUARIO

# Activar entorno virtual
source env/bin/activate

# Ir al proyecto
cd /home/USUARIO/VisionSystem

# Iniciar servidor Flask
python3 server.py &
SERVER_PID=$!

echo "Esperando inicializacion del servidor..."

# Esperar a que Flask responda
until curl -s http://127.0.0.1:5000 > /dev/null
do
    sleep 2
    echo "Servidor aun iniciando..."
done

echo "Servidor iniciado correctamente."

# Abrir navegador automaticamente
xdg-open http://127.0.0.1:5000

wait $SERVER_PID