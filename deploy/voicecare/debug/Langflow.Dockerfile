ARG LANGFLOW_IMAGE
FROM ${LANGFLOW_IMAGE}
COPY debug/components/voicecare/__init__.py pilot/agent_component.py pilot/faq_component.py pilot/intent_component.py pilot/workflow_*.py /app/approved-components/voicecare/
COPY pilot/agent_component.py pilot/agent_intents.py pilot/agent_tools.py pilot/faq_component.py pilot/hotel_*.py /app/voicecare-lib/
ENV PYTHONPATH=/app/voicecare-lib
COPY debug/select_components.py /app/select_voicecare_components.py
USER root
RUN install -d -o 1000 -g 1000 -m 0700 /app/voicecare-hotel && python /app/select_voicecare_components.py
USER user
