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

if [ -n "${S3_STREAM_BUCKET:-}" ]; then
  policy=$(cat <<POLICY
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicHlsRead",
      "Effect": "Allow",
      "Principal": { "AWS": ["*"] },
      "Action": ["s3:GetObject"],
      "Resource": ["arn:aws:s3:::${S3_STREAM_BUCKET}/*/hls/*"]
    }
  ]
}
POLICY
)
  aws_s3 s3api put-bucket-policy --bucket "$S3_STREAM_BUCKET" --policy "$policy"
  echo "hls read policy set: $S3_STREAM_BUCKET"
fi
