#!/bin/sh
# Prints the setup key (ZYVO_API_KEY): `docker compose exec api setup-key`.
# The dashboard asks for it once, to create the admin account. It is also the server's root API key.
set -eu
sed -n 's/^ZYVO_API_KEY=//p' /secrets/zyvo.env
