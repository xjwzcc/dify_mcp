ARG LANGFLOW_IMAGE
FROM ${LANGFLOW_IMAGE}
USER root
ENV OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 TOKENIZERS_PARALLELISM=false
COPY knowledge/fetch_model.py /app/fetch_voicecare_model.py
RUN python -m pip install --no-cache-dir 'onnxruntime==1.32.0' \
    && python /app/fetch_voicecare_model.py /app/knowledge-model
COPY --chmod=0644 knowledge/server.py pilot/hotel_retrieval.py /app/knowledge/
USER user
ENTRYPOINT []
CMD ["python", "/app/knowledge/server.py"]
