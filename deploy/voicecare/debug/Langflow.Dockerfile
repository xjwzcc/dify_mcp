ARG LANGFLOW_IMAGE
FROM ${LANGFLOW_IMAGE}
COPY studio/components/voicecare/__init__.py pilot/faq_component.py /app/approved-components/voicecare/
COPY debug/select_components.py /app/select_voicecare_components.py
USER root
RUN python /app/select_voicecare_components.py
USER user
