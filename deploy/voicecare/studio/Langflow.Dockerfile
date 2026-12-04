ARG LANGFLOW_IMAGE=langflowai/langflow:1.13.5@sha256:9d27b8a0020b9220185abf1d521213616d0aef8fae6cc79dafbcd0fa93fead9e
FROM ${LANGFLOW_IMAGE}
COPY studio/components/voicecare/__init__.py pilot/faq_component.py /app/approved-components/voicecare/
