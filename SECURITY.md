# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's private reporting instead:
**Security → Report a vulnerability** on this repository (https://github.com/iagolirapasssos/kastel/security/advisories/new).

Include what you found, how to reproduce it and what an attacker could do. You'll get an answer as soon as possible; please give a reasonable time for a fix before telling anyone else.

## Scope

- The web app in this repository (studio, rooms, `.kastel` files, teleprompter, Home).
- The relay server in `relay/`.

Out of scope: third-party services (GitHub Pages, Firebase Hosting, the public PeerJS server, YouTube), browser bugs, and copies of Kastel modified and published by other people.

## Design notes

See "Security model" in the [README](README.md#security-model).
