FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONUTF8=1 \
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Clone Physika and correct namespace-package discovery
# in this temporary installation copy.
RUN git clone --depth 1 https://github.com/deepforestsci/physika.git /opt/physika-src \
    && touch /opt/physika-src/physika/core/__init__.py \
    && touch /opt/physika-src/physika/core/elab/__init__.py \
    && touch /opt/physika-src/physika/utils/cic_utils/__init__.py

# Install CPU-only PyTorch and Physika dependencies.
RUN python -m pip install --no-cache-dir --upgrade pip setuptools wheel \
    && python -m pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu --no-deps torch \
    && python -m pip install --no-cache-dir filelock typing-extensions sympy networkx jinja2 fsspec setuptools ply numpy matplotlib \
    && python -m pip install --no-cache-dir --no-deps /opt/physika-src

# Fail the image build if the previously missing imports are unavailable.
RUN python -c "import physika.core.expr; import physika.core.environment; import physika.utils.cic_utils.inductive_utils; print('Physika import check passed')"

COPY . .

EXPOSE 10000

CMD ["python", "src/everest_live_bridge.py"]