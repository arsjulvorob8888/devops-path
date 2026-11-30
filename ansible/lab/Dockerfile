FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends openssh-server python3 sudo \
 && rm -rf /var/lib/apt/lists/* \
 && useradd -m -s /bin/bash student \
 && echo 'student ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/student \
 && mkdir -p /run/sshd /home/student/.ssh && chmod 700 /home/student/.ssh
COPY id_ed25519.pub /home/student/.ssh/authorized_keys
RUN chown -R student:student /home/student/.ssh && chmod 600 /home/student/.ssh/authorized_keys
EXPOSE 22
CMD ["/usr/sbin/sshd", "-D", "-e"]
