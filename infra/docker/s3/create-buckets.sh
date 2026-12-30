#!/bin/sh
# Creates the object-storage buckets (idempotent). Buckets are private:
# files are served through short-lived signed URLs only (child privacy, ADR 0004).
set -eu

for bucket in lms-media submissions artwork certificates cms-media projects; do
  echo "s3.bucket.create -name $bucket" | weed shell -master=s3:9333 || true
done

echo "s3.bucket.list" | weed shell -master=s3:9333
echo "buckets ready"
