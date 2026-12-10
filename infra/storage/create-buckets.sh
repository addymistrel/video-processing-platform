#!/bin/sh
set -eu

aws_s3() {
  aws --endpoint-url "$S3_ENDPOINT" "$@"
}

attempts=0
until aws_s3 s3api list-buckets >/dev/null 2>&1; do
  attempts=$((attempts + 1))
  if [ "$attempts" -ge 30 ]; then
    echo 'storage is not reachable, giving up' >&2
    exit 1
  fi
  sleep 2
done

for bucket in $S3_BUCKETS; do
  if aws_s3 s3api head-bucket --bucket "$bucket" 2>/dev/null; then
    echo "bucket exists: $bucket"
  else
    aws_s3 s3api create-bucket --bucket "$bucket"
    echo "bucket created: $bucket"
  fi
done

allow_public_read() {
  bucket=$1
  pattern=$2
  policy=$(cat <<POLICY
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicRead",
      "Effect": "Allow",
      "Principal": { "AWS": ["*"] },
      "Action": ["s3:GetObject"],
      "Resource": ["arn:aws:s3:::${bucket}/${pattern}"]
    }
  ]
}
POLICY
)
  aws_s3 s3api put-bucket-policy --bucket "$bucket" --policy "$policy"
  echo "public read policy set: $bucket/$pattern"
}

if [ -n "${S3_STREAM_BUCKET:-}" ]; then
  allow_public_read "$S3_STREAM_BUCKET" '*/hls/*'
fi

if [ -n "${S3_THUMBNAIL_BUCKET:-}" ]; then
  allow_public_read "$S3_THUMBNAIL_BUCKET" '*/thumbnail.jpg'
fi
