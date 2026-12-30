#!/bin/sh
# Starts SeaweedFS with an S3 gateway. The only identity is the platform's own
# key pair, so anonymous access is denied and every bucket is private.
set -eu

cat > /tmp/s3.json <<EOF
{
  "identities": [
    {
      "name": "platform",
      "credentials": [{ "accessKey": "${S3_ACCESS_KEY}", "secretKey": "${S3_SECRET_KEY}" }],
      "actions": ["Admin", "Read", "List", "Tagging", "Write"]
    }
  ]
}
EOF

# Each bucket grabs several volumes on its first write. The defaults (8 volumes of 30 GB)
# run out after one bucket and the next bucket's first upload hangs, so: many small volumes.
exec weed server -dir=/data -ip.bind=0.0.0.0 \
  -volume.max=100 -master.volumeSizeLimitMB=64 -master.volumePreallocate=false \
  -s3 -s3.port=8333 -s3.config=/tmp/s3.json
