import os
from dotenv import load_dotenv

load_dotenv()

def _db_url():
    url = os.getenv('DATABASE_URL', 'sqlite:///analyzer.db')
    if url.startswith('postgres://'):
        url = url.replace('postgres://', 'postgresql://', 1)
    return url

class Config:
    GITHUB_TOKEN = os.getenv('GITHUB_TOKEN')
    SQLALCHEMY_DATABASE_URI = _db_url()
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        'pool_pre_ping': True,  
        'pool_recycle': 300,
    }
    SECRET_KEY = os.getenv('SECRET_KEY', 'dev-secret-key')
    DEBUG = os.getenv('DEBUG', 'True') == 'True'